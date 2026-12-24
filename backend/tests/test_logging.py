"""Structured logging with request IDs (#47).

Every log line is one JSON object carrying the request ID of the HTTP request it was written in.
A retried model call and a failed database health check each leave exactly one WARNING record.
"""

import json
import logging
import logging.config
import re
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

import httpx
import pytest
import uvicorn.config
from fastapi.testclient import TestClient
from mcp.server.mcpserver import MCPServer

from fakes import FakeClock
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.providers.foundry import FoundryModelClient
from kingsturn.application.ports.model_client import ModelRequest, UserMessage
from kingsturn.composition import AppDependencies
from kingsturn.config import Settings
from kingsturn.main import create_app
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

    assert re.fullmatch(r"[0-9a-f]{32}", response.headers["x-request-id"])


# --- database health -----------------------------------------------------------------------------


def check_refusing_database() -> str:
    """Ask for the health of a database that refuses the connection; returns the status served."""
    # Port 1 refuses at once, so the check fails without waiting for the connect timeout.
    refusing = Database(f"postgresql+psycopg://kingsturn:{PASSWORD}@127.0.0.1:1/none")
    client = TestClient(create_app(Settings(), AppDependencies(database=refusing)))
    response = client.get("/api/health/database", headers={"X-Request-ID": "health-1"})
    status: str = response.json()["status"]
    return status


def test_a_database_health_failure_logs_one_warning_with_the_request_id(
    caplog: pytest.LogCaptureFixture,
) -> None:
    status = check_refusing_database()

    assert status == "unreachable"
    [record] = warnings_from_kingsturn(caplog)
    line = as_json(record)
    assert line["level"] == "WARNING"
    assert line["request_id"] == "health-1"
    assert line["message"] == "Database health check failed"
    assert line["database"] == "postgresql+psycopg://kingsturn:***@127.0.0.1:1/none"
    assert "OperationalError" in line["exc_info"]


def test_a_database_health_failure_logs_no_password(caplog: pytest.LogCaptureFixture) -> None:
    check_refusing_database()

    [_] = warnings_from_kingsturn(caplog)
    assert PASSWORD not in json.dumps([as_json(record) for record in caplog.records])


# --- model-call retries --------------------------------------------------------------------------


async def call_a_model_that_is_rate_limited_once() -> None:
    """One Foundry call, refused with HTTP 429 and then answered, under the ID ``game-7``."""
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


@pytest.mark.anyio
async def test_a_retried_model_call_logs_one_warning_with_the_request_id(
    caplog: pytest.LogCaptureFixture,
) -> None:
    await call_a_model_that_is_rate_limited_once()

    [record] = warnings_from_kingsturn(caplog)
    line = as_json(record)
    assert line["request_id"] == "game-7"
    assert line["message"] == "Model call failed; retrying"
    assert (line["model"], line["attempt"], line["status_code"]) == ("gpt-4.1-mini", 1, 429)
    assert line["sleep_seconds"] == 2.0


@pytest.mark.anyio
async def test_a_retried_model_call_logs_no_api_key(caplog: pytest.LogCaptureFixture) -> None:
    await call_a_model_that_is_rate_limited_once()

    [_] = warnings_from_kingsturn(caplog)
    assert "test-key" not in json.dumps([as_json(record) for record in caplog.records])


def test_log_lines_outside_a_request_have_no_request_id() -> None:
    record = logging.LogRecord("kingsturn.test", logging.INFO, __file__, 1, "hello", None, None)

    line = as_json(record)

    assert line["request_id"] is None
    assert line["message"] == "hello"
    assert line["logger"] == "kingsturn.test"


# --- the stdout stream: JSON only, one line per record (#78) -------------------------------------

_THIRD_PARTY = ("httpx", "httpcore", "azure")
_UVICORN = ("uvicorn", "uvicorn.error", "uvicorn.access")


@contextmanager
def clean_logging() -> Iterator[None]:
    """Run with no log handlers installed (pytest's own included), then restore everything."""
    loggers = [logging.getLogger(n) for n in ("", "kingsturn", *_THIRD_PARTY, *_UVICORN)]
    saved = [(lg, list(lg.handlers), lg.level, lg.propagate, lg.disabled) for lg in loggers]
    for logger in loggers:
        logger.handlers.clear()
    try:
        yield
    finally:
        for logger, handlers, level, propagate, disabled in saved:
            logger.handlers[:] = handlers
            logger.setLevel(level)
            logger.propagate = propagate
            logger.disabled = disabled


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


def test_uvicorn_lines_are_json_and_its_access_log_is_off(
    capsys: pytest.CaptureFixture[str],
) -> None:
    with clean_logging():
        logging.config.dictConfig(uvicorn.config.LOGGING_CONFIG)  # what uvicorn installs at start
        configure_logging("INFO")

        logging.getLogger("uvicorn.error").info("Application startup complete.")
        logging.getLogger("uvicorn.access").info(
            '%s - "%s %s HTTP/%s" %d', "127.0.0.1:5000", "GET", "/api/health", "1.1", 200
        )

    captured = capsys.readouterr()
    [line] = captured.out.splitlines()
    assert json.loads(line)["message"] == "Application startup complete."
    assert json.loads(line)["logger"] == "uvicorn.error"
    assert captured.err == ""


def test_each_http_request_is_one_json_line_with_its_request_id_and_no_query_string(
    capsys: pytest.CaptureFixture[str],
) -> None:
    with clean_logging():
        client = TestClient(create_app(Settings()))

        client.get("/api/health?token=s3cret", headers={"X-Request-ID": "req-85"})

    lines = [json.loads(line) for line in capsys.readouterr().out.splitlines()]
    [request] = [line for line in lines if line["logger"] == "kingsturn.http"]
    assert request["message"] == "GET /api/health 200"
    assert (request["method"], request["path"], request["status_code"]) == (
        "GET",
        "/api/health",
        200,
    )
    assert request["request_id"] == "req-85"
    assert request["duration_ms"] >= 0
    assert "s3cret" not in json.dumps(lines)


def test_uvicorns_terminal_colour_copy_of_a_message_is_not_written(
    capsys: pytest.CaptureFixture[str],
) -> None:
    with clean_logging():
        logging.config.dictConfig(uvicorn.config.LOGGING_CONFIG)  # what uvicorn installs at start
        configure_logging("INFO")

        logging.getLogger("uvicorn.error").info(
            "Started server process [%d]",
            42,
            extra={"color_message": "Started server process [\x1b[36m%d\x1b[0m]"},
        )

    [line] = capsys.readouterr().out.splitlines()
    assert json.loads(line)["message"] == "Started server process [42]"
    assert "color_message" not in json.loads(line)
