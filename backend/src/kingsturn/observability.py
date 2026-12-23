"""Structured logging: one JSON object per line, tagged with the request it was written in (#47).

``configure_logging`` is called once by ``create_app``. ``RequestIdMiddleware`` gives every HTTP
request an ID (a safe incoming ``X-Request-ID`` is kept, otherwise a new one is made), binds it for
the request's duration and returns it in the response, so a line in the Azure log stream can be
matched to the request (and the Game) that wrote it. It also logs one line per request (method, path
without the query string, status, duration) in place of uvicorn's access log, which
``configure_logging`` turns off; uvicorn's other loggers lose their plain-text handlers and write
JSON through the root handler like everything else (#85).

Fields passed with ``extra={...}`` become top-level JSON keys, so log calls stay greppable:
``logger.warning("Model call failed; retrying", extra={"attempt": 2, "status_code": 429})``.
"""

import json
import logging
import re
import sys
import time
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import Any

from starlette.types import ASGIApp, Message, Receive, Scope, Send

REQUEST_ID_HEADER = "x-request-id"
# An incoming ID is kept only if it cannot break a log line or a header.
_SAFE_REQUEST_ID = re.compile(r"[A-Za-z0-9._-]{1,64}")

_http_logger = logging.getLogger("kingsturn.http")

_request_id: ContextVar[str | None] = ContextVar("request_id", default=None)

# Attributes every LogRecord has; anything else on a record came from ``extra=``.
_STANDARD_ATTRIBUTES = frozenset(
    vars(logging.LogRecord("", 0, "", 0, "", None, None)).keys()
    | {"message", "asctime"}
    # Uvicorn's copy of its message with terminal colour codes: noise in a JSON stream (#85).
    | {"color_message"}
)


def current_request_id() -> str | None:
    """The ID of the request being handled, or ``None`` outside a request."""
    return _request_id.get()


@contextmanager
def bound_request_id(request_id: str) -> Iterator[None]:
    """Tag every log line written inside the block with ``request_id``."""
    token = _request_id.set(request_id)
    try:
        yield
    finally:
        _request_id.reset(token)


class JsonFormatter(logging.Formatter):
    """Formats a record as one JSON object with its level, logger, request ID and extra fields."""

    def format(self, record: logging.LogRecord) -> str:
        line: dict[str, Any] = {
            "timestamp": datetime.fromtimestamp(record.created, UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": getattr(record, "request_id", None),
        }
        line.update(
            (key, value)
            for key, value in vars(record).items()
            if key not in _STANDARD_ATTRIBUTES and key != "request_id"
        )
        if record.exc_info:
            line["exc_info"] = self.formatException(record.exc_info)
        return json.dumps(line, default=str, ensure_ascii=False)


def _install_record_factory() -> None:
    """Stamp the current request ID on every record when it is created, for every handler.

    Done at record creation (not in a handler filter) so the ID is right whichever handler reads
    the record, and whenever it is formatted. Installed once, when this module is imported.
    """
    previous = logging.getLogRecordFactory()
    if getattr(previous, "stamps_request_id", False):
        return

    def factory(*args: object, **kwargs: object) -> logging.LogRecord:
        record = previous(*args, **kwargs)
        record.request_id = current_request_id()
        return record

    # A marker attribute on the function object, so a second call does not wrap the factory again.
    factory.stamps_request_id = True  # type: ignore[attr-defined]
    logging.setLogRecordFactory(factory)


_install_record_factory()

_HANDLER_NAME = "kingsturn-json"


_THIRD_PARTY_LOGGERS = ("httpx", "httpcore", "azure")
# Uvicorn installs its own plain-text handlers on these before the app is imported (#85).
_UVICORN_LOGGERS = ("uvicorn", "uvicorn.error", "uvicorn.access")


def configure_logging(level: str = "INFO", third_party_level: str = "WARNING") -> None:
    """Send every log record to stdout as one JSON line. Safe to call more than once.

    The JSON handler sits on the root logger, so KingsTurn's own records (``kingsturn.*``, at
    ``level``) and third-party ones (``httpx``, ``httpcore``, ``azure.*``, at ``third_party_level``)
    share one stream. Having a root handler also makes the MCP library's later
    ``logging.basicConfig()`` call (it runs whenever an ``MCPServer`` is built) do nothing.
    """
    logging.getLogger("kingsturn").setLevel(level)
    for name in _THIRD_PARTY_LOGGERS:
        logging.getLogger(name).setLevel(third_party_level)
    for name in _UVICORN_LOGGERS:
        uvicorn_logger = logging.getLogger(name)
        uvicorn_logger.handlers.clear()
        uvicorn_logger.propagate = True
    # Each request is logged by RequestIdMiddleware instead, with its request ID and duration.
    logging.getLogger("uvicorn.access").disabled = True
    root = logging.getLogger()
    if any(handler.get_name() == _HANDLER_NAME for handler in root.handlers):
        return
    handler = logging.StreamHandler(sys.stdout)
    handler.set_name(_HANDLER_NAME)
    handler.setFormatter(JsonFormatter())
    root.addHandler(handler)


class RequestIdMiddleware:
    """Binds a request ID for each HTTP request and returns it as ``X-Request-ID``."""

    def __init__(self, app: ASGIApp) -> None:
        self._app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return
        request_id = _incoming_request_id(scope) or uuid.uuid4().hex
        status_code = 500  # if the app fails before it starts a response
        started = time.perf_counter()

        async def send_with_id(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
                headers = list(message.get("headers", []))
                headers.append((REQUEST_ID_HEADER.encode(), request_id.encode()))
                message["headers"] = headers
            await send(message)

        with bound_request_id(request_id):
            try:
                await self._app(scope, receive, send_with_id)
            finally:
                _log_request(scope, status_code, time.perf_counter() - started)


def _log_request(scope: Scope, status_code: int, seconds: float) -> None:
    """One line per HTTP request, in place of uvicorn's access log (#85). No query string: it may
    carry values that do not belong in logs."""
    method, path = scope["method"], scope["path"]
    _http_logger.info(
        "%s %s %d",
        method,
        path,
        status_code,
        extra={
            "method": method,
            "path": path,
            "status_code": status_code,
            "duration_ms": round(seconds * 1000, 1),
        },
    )


def _incoming_request_id(scope: Scope) -> str | None:
    for name, value in scope.get("headers", []):
        if name.decode("latin-1").lower() == REQUEST_ID_HEADER:
            text = value.decode("latin-1")
            return text if _SAFE_REQUEST_ID.fullmatch(text) else None
    return None
