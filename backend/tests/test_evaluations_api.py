"""The Referee through the HTTP API, with the real Stockfish and real PostgreSQL (#125, seam 1).

A Game is played to its end with the fake Model (Fool's Mate), then evaluated through
``POST /api/games/{id}/evaluations`` and read back through ``GET``. The move quality rules
themselves are tested at seam 2 (``test_move_quality.py``) and the evaluate-a-Game service with a
scripted Referee (``test_game_evaluation.py``); here the real Engine shows that repeated runs are
identical and that a re-evaluation adds a set without touching the first.

Searches use few nodes, so the suite stays fast; the deterministic guarantee does not depend on
the node count. Without a Stockfish binary these tests are skipped locally and fail in CI.
"""

import os
import time
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from fakes import FakeModelClient, submit_move
from kingsturn.adapters.engine.stockfish import StockfishReferee, find_stockfish
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.config import Settings
from kingsturn.domain.referee import RefereeSettings
from kingsturn.main import AppDependencies, create_app
from test_games_api import start_game

FOOLS_MATE = ["f3", "e5", "g4", "Qh4#"]
FEW_NODES = {"nodes": 20_000, "hash_mb": 16}

# The binary as the app finds it: the configured path (Settings), else the PATH or Debian's.
STOCKFISH = Settings().stockfish_path or find_stockfish()
if STOCKFISH is None and os.environ.get("CI"):
    pytest.fail("Stockfish must be installed in CI", pytrace=False)
pytestmark = pytest.mark.skipif(STOCKFISH is None, reason="no Stockfish binary found")


@pytest.fixture
def api(database: Database) -> Iterator[TestClient]:
    assert STOCKFISH is not None
    seed_slice_one(database)
    referee = StockfishReferee(STOCKFISH)
    dependencies = AppDependencies(
        database=database,
        model_client=FakeModelClient(submit_move(move) for move in FOOLS_MATE),
        referee=referee,
        # The worker evaluates every finished Game; few nodes keep the test fast.
        referee_settings=RefereeSettings(**FEW_NODES),
    )
    app = create_app(Settings(game_poll_interval_seconds=0.01), dependencies)
    with TestClient(app) as client:
        yield client


def evaluate(api: TestClient, game_id: str, settings: dict[str, int]) -> dict[str, Any]:
    response = api.post(f"/api/games/{game_id}/evaluations", json=settings)
    assert response.status_code == 201, response.text
    evaluation: dict[str, Any] = response.json()
    return evaluation


def evaluations(api: TestClient, game_id: str) -> list[dict[str, Any]]:
    response = api.get(f"/api/games/{game_id}/evaluations")
    assert response.status_code == 200, response.text
    sets: list[dict[str, Any]] = response.json()
    return sets


def judged(evaluation: dict[str, Any]) -> list[dict[str, Any]]:
    """What the Referee and the metrics produced, without the set's own id and time."""
    return evaluation["moves"]  # type: ignore[no-any-return]


def test_a_known_short_game_gets_the_same_evaluations_on_repeated_runs(api: TestClient) -> None:
    game = start_game(api)

    first = evaluate(api, game["id"], FEW_NODES)
    second = evaluate(api, game["id"], FEW_NODES)

    assert judged(first) == judged(second)
    assert first["id"] != second["id"]
    assert [move["move_uci"] for move in judged(first)] == ["f2f3", "e7e5", "g2g4", "d8h4"]
    # g4 allows mate in one, and Qh4# is the only mate.
    assert judged(first)[2]["move_class"] == "blunder"
    assert judged(first)[3]["move_class"] in ("best", "great")
    assert judged(first)[3]["score_after"] == {"centipawns": None, "mate": 0}


def test_an_evaluation_records_the_engine_settings_and_metric_definitions(
    api: TestClient,
) -> None:
    game = start_game(api)

    evaluation = evaluate(api, game["id"], FEW_NODES)

    assert evaluation["engine"].startswith("Stockfish")
    assert evaluation["settings"] == {"nodes": 20_000, "hash_mb": 16, "threads": 1, "multipv": 2}
    assert evaluation["metric_definitions_version"] == "v1"
    assert evaluation["totals"]["white"]["moves"] == 2
    assert evaluation["totals"]["black"]["moves"] == 2
    assert evaluation["totals"]["game"]["moves"] == 4
    assert evaluation["totals"]["white"]["class_counts"]["blunder"] >= 1


def test_re_evaluating_with_other_settings_stores_a_second_set_and_keeps_the_first(
    api: TestClient,
) -> None:
    game = start_game(api)
    first = evaluate(api, game["id"], FEW_NODES)

    second = evaluate(api, game["id"], {"nodes": 40_000, "hash_mb": 32})

    stored = evaluations(api, game["id"])
    assert first in stored
    assert second in stored
    assert stored.index(first) < stored.index(second)
    assert second["settings"]["nodes"] == 40_000


def test_the_worker_evaluates_every_finished_game(api: TestClient) -> None:
    game = start_game(api)

    [automatic] = wait_for_evaluations(api, game["id"])

    assert automatic["settings"]["nodes"] == FEW_NODES["nodes"]


def test_an_unknown_game_has_no_evaluations(api: TestClient) -> None:
    missing = "00000000-0000-0000-0000-000000000000"

    assert api.get(f"/api/games/{missing}/evaluations").status_code == 404
    assert api.post(f"/api/games/{missing}/evaluations", json=FEW_NODES).status_code == 404


def test_settings_without_a_node_limit_are_refused(api: TestClient) -> None:
    game = start_game(api)

    response = api.post(f"/api/games/{game['id']}/evaluations", json={"nodes": 0, "hash_mb": 16})

    assert response.status_code == 422


def wait_for_evaluations(api: TestClient, game_id: str, timeout: float = 20.0) -> list[Any]:
    deadline = time.monotonic() + timeout
    while not (sets := evaluations(api, game_id)):
        assert time.monotonic() < deadline, "the worker did not evaluate the Game"
        time.sleep(0.05)
    return sets
