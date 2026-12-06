"""Structured logging with request IDs (#47).

Every log line is one JSON object carrying the request ID of the HTTP request it was written in.
A retried model call and a failed database health check each leave exactly one WARNING record.
"""

import json
import logging
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from mcp.server.mcpserver import MCPServer

from fakes import FakeClock
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.providers.foundry import FoundryModelClient
from kingsturn.application.ports.model_client import ModelRequest, UserMessage
from kingsturn.config import Settings
from kingsturn.main import AppDependencies, create_app
from kingsturn.observability import JsonFormatter, bound_request_id, configure_logging

PASSWORD = "s3cret-pass"  # noqa: S105 - a fake credential the logs must not contain


def as_json(record: logging.LogRecord) -> dict[str, Any]:
    line: dict[str, Any] = json.loads(JsonFormatter().format(record))
    return line


def warnings_from_kingsturn(caplog: pytest.LogCaptureFixture) -> list[logging.LogRecord]:
    return [
        r for r in caplog.records if r.name.startswith("kingsturn") and r.levelno == logging.WARNING
    ]


# --- request IDs ---------------------------------------------------------------------------------


def test_a_request_id_is_generated_and_returned() -> None:
    client = TestClient(create_app(Settings()))

    response = client.get("/api/health")

    assert len(response.headers["x-request-id"]) == 32


def test_a_safe_incoming_request_id_is_kept() -> None:
    client = TestClient(create_app(Settings()))

    response = client.get("/api/health", headers={"X-Request-ID": "frontend-42.a_b"})

    assert response.headers["x-request-id"] == "frontend-42.a_b"


def test_an_unsafe_incoming_request_id_is_replaced() -> None:
    client = TestClient(create_app(Settings()))

    response = client.get("/api/health", headers={"X-Request-ID": 'x"\n{evil}' * 20})

    assert response.headers["x-request-id"].isalnum()


# --- database health -----------------------------------------------------------------------------


def test_a_database_health_failure_logs_one_warning_with_the_request_id(
    caplog: pytest.LogCaptureFixture,
) -> None:
    # Port 1 refuses at once, so the check fails without waiting for the connect timeout.
    refusing = Database(f"postgresql+psycopg://kingsturn:{PASSWORD}@127.0.0.1:1/none")
    client = TestClient(create_app(Settings(), AppDependencies(database=refusing)))

    response = client.get("/api/health/database", headers={"X-Request-ID": "health-1"})

    assert response.json()["status"] == "unreachable"
    [record] = warnings_from_kingsturn(caplog)
    line = as_json(record)
    assert line["level"] == "WARNING"
    assert line["request_id"] == "health-1"
    assert line["message"] == "Database health check failed"
    assert line["database"] == "postgresql+psycopg://kingsturn:***@127.0.0.1:1/none"
    assert "OperationalError" in line["exc_info"]
    assert PASSWORD not in json.dumps(line)


# --- model-call retries --------------------------------------------------------------------------


@pytest.mark.anyio
async def test_a_retried_model_call_logs_one_warning_with_the_request_id(
    caplog: pytest.LogCaptureFixture,
) -> None:
    answers = iter(
        [
            httpx.Response(429, headers={"retry-after": "2"}, json={"error": "slow down"}),
            httpx.Response(
                200,
                json={
                    "choices": [
                        {"message": {"content": "e4"}, "finish_reason": "stop", "index": 0}
                    ],
                    "usage": {"prompt_tokens": 5, "completion_tokens": 1},
                },
            ),
        ]
    )
    clock = FakeClock()
    client = FoundryModelClient(
        endpoint="https://foundry.test",
        api_key="test-key",
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(lambda _: next(answers))),
        sleep=clock.sleep,
        clock=clock,
    )
    request = ModelRequest(model="gpt-4.1-mini", messages=(UserMessage("Your move."),))

    with bound_request_id("game-7"):
        await client.complete(request)

    [record] = warnings_from_kingsturn(caplog)
    line = as_json(record)
    assert line["request_id"] == "game-7"
    assert line["message"] == "Model call failed; retrying"
    assert (line["model"], line["attempt"], line["status_code"]) == ("gpt-4.1-mini", 1, 429)
    assert line["sleep_seconds"] == 2.0
    assert "test-key" not in json.dumps(line)


def test_log_lines_outside_a_request_have_no_request_id() -> None:
    record = logging.LogRecord("kingsturn.test", logging.INFO, __file__, 1, "hello", None, None)

    line = as_json(record)

    assert line["request_id"] is None
    assert line["message"] == "hello"
    assert line["logger"] == "kingsturn.test"


# --- the stdout stream: JSON only, one line per record (#78) -------------------------------------

_THIRD_PARTY = ("httpx", "httpcore", "azure")


@contextmanager
def clean_logging() -> Iterator[None]:
    """Run with no log handlers installed (pytest's own included), then restore everything."""
    root = logging.getLogger()
    names = ("kingsturn", *_THIRD_PARTY)
    saved = [(logging.getLogger(n), list(logging.getLogger(n).handlers)) for n in names]
    saved_levels = [(logging.getLogger(n), logging.getLogger(n).level) for n in names]
    saved_propagate = logging.getLogger("kingsturn").propagate
    root_handlers, root_level = list(root.handlers), root.level
    root.handlers.clear()
    for logger, _ in saved:
        logger.handlers.clear()
    try:
        yield
    finally:
        _restore(root, names, saved, saved_levels, saved_propagate, root_handlers, root_level)


def _restore(
    root: logging.Logger,
    names: tuple[str, ...],
    saved: list[tuple[logging.Logger, list[logging.Handler]]],
    saved_levels: list[tuple[logging.Logger, int]],
    saved_propagate: bool,
    root_handlers: list[logging.Handler],
    root_level: int,
) -> None:
    for logger in (root, *(logging.getLogger(n) for n in names)):
        logger.handlers.clear()
    root.handlers.extend(root_handlers)
    root.setLevel(root_level)
    for logger, handlers in saved:
        logger.handlers.extend(handlers)
    for logger, level in saved_levels:
        logger.setLevel(level)
    logging.getLogger("kingsturn").propagate = saved_propagate


def test_a_kingsturn_record_is_one_json_line_even_after_the_mcp_library_configures_logging(
    capsys: pytest.CaptureFixture[str],
) -> None:
    with clean_logging():
        configure_logging("INFO")
        MCPServer("kingsturn")  # the MCP library calls logging.basicConfig() when a server is built

        logging.getLogger("kingsturn.test").info("hello from kingsturn")

    captured = capsys.readouterr()
    [line] = captured.out.splitlines()
    assert json.loads(line)["message"] == "hello from kingsturn"
    assert captured.err == ""


def test_third_party_records_are_written_as_json_at_the_configured_level(
    capsys: pytest.CaptureFixture[str],
) -> None:
    with clean_logging():
        configure_logging("INFO", third_party_level="DEBUG")

        logging.getLogger("httpx").debug("HTTP Request: POST https://foundry.test")
        logging.getLogger("azure.identity").debug("token requested")

    lines = [json.loads(line) for line in capsys.readouterr().out.splitlines()]
    assert [(line["logger"], line["message"]) for line in lines] == [
        ("httpx", "HTTP Request: POST https://foundry.test"),
        ("azure.identity", "token requested"),
    ]


def test_by_default_third_party_info_is_dropped_and_their_warnings_are_json(
    capsys: pytest.CaptureFixture[str],
) -> None:
    with clean_logging():
        logging.getLogger().setLevel(logging.INFO)  # as basicConfig(level=INFO) used to leave it
        configure_logging("INFO")

        logging.getLogger("httpx").info("HTTP Request: POST https://foundry.test")
        logging.getLogger("azure.core.pipeline").info("Request URL: 'https://login.test'")
        logging.getLogger("azure.identity").warning("token expires soon")

    [line] = capsys.readouterr().out.splitlines()
    assert json.loads(line)["message"] == "token expires soon"
