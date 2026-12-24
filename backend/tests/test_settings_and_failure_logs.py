"""What a wrong setting and a failure leave behind for whoever reads the log (#327)."""

import asyncio
import logging
from decimal import Decimal

import chess
import chess.engine
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from fakes import FakeModelClient
from kingsturn.adapters.engine.stockfish import StockfishReferee
from kingsturn.adapters.http.dependencies import lineup
from kingsturn.composition import AppDependencies
from kingsturn.config import Settings
from kingsturn.domain.referee import REFEREE_SETTINGS_V1
from kingsturn.main import create_app
from kingsturn.runner import run


@pytest.mark.parametrize(
    ("setting", "value"),
    [
        ("game_poll_interval_seconds", "0"),
        ("game_poll_interval_seconds", "-1"),
        ("game_poll_interval_seconds", "inf"),
        ("global_spending_cap_usd", "-0.01"),
    ],
)
def test_a_setting_out_of_range_is_refused_by_name(
    setting: str, value: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv(f"KINGSTURN_{setting.upper()}", value)

    with pytest.raises(ValidationError, match=setting):
        Settings()


def test_a_spending_cap_of_zero_is_allowed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("KINGSTURN_GLOBAL_SPENDING_CAP_USD", "0")

    assert Settings().global_spending_cap_usd == Decimal(0)


def test_the_runner_says_which_of_its_two_settings_it_lacks(
    caplog: pytest.LogCaptureFixture,
) -> None:
    with caplog.at_level(logging.ERROR):
        assert asyncio.run(run(Settings(), AppDependencies(model_client=FakeModelClient()))) == 1

    [record] = [r for r in caplog.records if r.name == "kingsturn.runner"]
    assert vars(record)["database_configured"] is False
    assert vars(record)["model_client_configured"] is True


def failing_client(
    settings: Settings | None = None, *, raise_server_exceptions: bool = False
) -> TestClient:
    """A client of an app whose ``GET /api/models`` fails with an error nobody expected."""

    def broken() -> None:
        raise RuntimeError("boom")

    app = create_app(settings or Settings(), AppDependencies())
    app.dependency_overrides[lineup] = broken
    return TestClient(app, raise_server_exceptions=raise_server_exceptions)


def test_an_internal_error_is_logged_with_the_request_it_happened_in(
    caplog: pytest.LogCaptureFixture,
) -> None:
    with caplog.at_level(logging.ERROR):
        failing_client().get("/api/models")

    [record] = [r for r in caplog.records if r.name == "kingsturn.adapters.http.problems"]
    assert (vars(record)["method"], vars(record)["path"]) == ("GET", "/api/models")


def test_an_internal_errors_answer_and_its_log_line_with_the_traceback_carry_the_request_id(
    caplog: pytest.LogCaptureFixture,
) -> None:
    with caplog.at_level(logging.ERROR):
        response = failing_client().get("/api/models", headers={"X-Request-ID": "req-1"})

    assert (response.status_code, response.json()["code"]) == (500, "internal_error")
    assert response.headers.get_list("x-request-id") == ["req-1"]
    [record] = [r for r in caplog.records if r.name == "kingsturn.adapters.http.problems"]
    assert vars(record)["request_id"] == "req-1"
    assert record.exc_info is not None
    assert str(record.exc_info[1]) == "boom"


def test_a_frontend_on_another_origin_may_read_the_answer_to_an_internal_error() -> None:
    origin = "http://localhost:5173"
    client = failing_client(Settings(cors_origins=[origin]))

    response = client.get("/api/models", headers={"Origin": origin})

    assert response.status_code == 500
    assert response.headers["access-control-allow-origin"] == origin


def test_an_internal_error_still_reaches_the_server_that_logs_its_traceback() -> None:
    with pytest.raises(RuntimeError, match="boom"):
        failing_client(raise_server_exceptions=True).get("/api/models")


class BrokenEngine:
    """An Engine process that dies in a search and then cannot be told to quit."""

    async def configure(self, options: object) -> None:
        pass

    async def analyse(self, *args: object, **kwargs: object) -> None:
        raise chess.engine.EngineTerminatedError("the search died")

    async def quit(self) -> None:
        raise OSError("broken pipe")


def test_an_engine_that_cannot_quit_is_logged_and_the_search_error_stays(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    async def start(path: str) -> tuple[None, BrokenEngine]:
        return None, BrokenEngine()

    monkeypatch.setattr(chess.engine, "popen_uci", start)
    referee = StockfishReferee("stockfish")

    with (
        caplog.at_level(logging.WARNING),
        pytest.raises(chess.engine.EngineTerminatedError, match="the search died"),
    ):
        asyncio.run(referee.analyse(chess.Board(), REFEREE_SETTINGS_V1))

    [record] = [r for r in caplog.records if r.name == "kingsturn.adapters.engine.stockfish"]
    assert record.exc_info is not None
    assert record.exc_info[0] is OSError
