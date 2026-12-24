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
from collections.abc import Iterator
from typing import Any

import pytest

from app_client import (
    UNKNOWN_ID,
    AppClient,
    app_client,
    evaluation_sets,
    refused_fields,
    start_game,
)
from fakes import FakeModelClient, submit_move
from kingsturn.adapters.engine.stockfish import StockfishReferee, find_stockfish
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.config import Settings
from kingsturn.domain.referee import RefereeSettings
from known_games import FOOLS_MATE

FEW_NODES = {"nodes": 20_000, "hash_mb": 16}

# The binary as the app finds it: the configured path (Settings), else the PATH or Debian's.
STOCKFISH = Settings().stockfish_path or find_stockfish()
if STOCKFISH is None and os.environ.get("CI"):
    pytest.fail("Stockfish must be installed in CI", pytrace=False)
pytestmark = pytest.mark.skipif(STOCKFISH is None, reason="no Stockfish binary found")


@pytest.fixture
def api(database: Database) -> Iterator[AppClient]:
    assert STOCKFISH is not None
    seed_slice_one(database)
    with app_client(
        database,
        FakeModelClient(submit_move(move) for move in FOOLS_MATE),
        referee=StockfishReferee(STOCKFISH),
        # The worker evaluates every finished Game; few nodes keep the test fast.
        referee_settings=RefereeSettings(**FEW_NODES),
    ) as client:
        yield client


def evaluate(api: AppClient, game_id: str, settings: dict[str, int]) -> dict[str, Any]:
    response = api.post(f"/api/games/{game_id}/evaluations", json=settings)
    assert response.status_code == 201, response.text
    evaluation: dict[str, Any] = response.json()
    return evaluation


def judged_moves(evaluation: dict[str, Any]) -> list[dict[str, Any]]:
    """What the Referee and the metrics produced, without the set's own id and time."""
    moves: list[dict[str, Any]] = evaluation["moves"]
    return moves


def test_a_known_short_game_gets_the_same_evaluations_on_repeated_runs(api: AppClient) -> None:
    game = start_game(api)

    first = evaluate(api, game["id"], FEW_NODES)
    second = evaluate(api, game["id"], FEW_NODES)

    assert judged_moves(first) == judged_moves(second)
    assert first["id"] != second["id"]
    assert [move["move_uci"] for move in judged_moves(first)] == ["f2f3", "e7e5", "g2g4", "d8h4"]


def test_the_engine_judges_the_blunder_and_the_mate_in_a_known_short_game(api: AppClient) -> None:
    game = start_game(api)

    moves = judged_moves(evaluate(api, game["id"], FEW_NODES))

    # g4 allows mate in one, and Qh4# is the only mate.
    assert moves[2]["move_class"] == "blunder"
    assert moves[3]["move_class"] in ("best", "great")
    assert moves[3]["evaluation_after"] == {"centipawns": None, "mate": 0}


def test_an_evaluation_records_the_engine_settings_and_metric_definitions(
    api: AppClient,
) -> None:
    game = start_game(api)

    evaluation = evaluate(api, game["id"], FEW_NODES)

    assert evaluation["engine"].startswith("Stockfish")
    assert evaluation["settings"] == {"nodes": 20_000, "hash_mb": 16, "threads": 1, "multipv": 2}
    assert evaluation["metric_definitions_version"] == "v1"


def test_an_evaluation_totals_the_moves_of_each_side_and_of_the_game(api: AppClient) -> None:
    game = start_game(api)

    evaluation = evaluate(api, game["id"], FEW_NODES)

    assert evaluation["totals"]["white"]["moves"] == 2
    assert evaluation["totals"]["black"]["moves"] == 2
    assert evaluation["totals"]["game"]["moves"] == 4
    assert evaluation["totals"]["white"]["class_counts"]["blunder"] >= 1


def test_re_evaluating_with_other_settings_stores_a_second_set_and_keeps_the_first(
    api: AppClient,
) -> None:
    game = start_game(api)
    first = evaluate(api, game["id"], FEW_NODES)

    second = evaluate(api, game["id"], {"nodes": 40_000, "hash_mb": 32})

    stored = evaluation_sets(api, game["id"])
    assert first in stored
    assert second in stored
    assert stored.index(first) < stored.index(second)
    assert second["settings"]["nodes"] == 40_000


def test_the_worker_evaluates_every_finished_game(api: AppClient) -> None:
    game = start_game(api)

    # Within two more polls, not just some time later, which is why this is not
    # ``wait_until_evaluated``: the worker evaluates a Game it played before it announces the poll
    # that played it, and of two more polls the second began after this wait did (#162).
    if not evaluation_sets(api, game["id"]):
        assert api.polls.wait_for_more(2), "the worker stopped polling"
    [automatic] = evaluation_sets(api, game["id"])

    assert automatic["settings"]["nodes"] == FEW_NODES["nodes"]


def test_reading_the_evaluations_of_an_unknown_game_is_404(api: AppClient) -> None:
    response = api.get(f"/api/games/{UNKNOWN_ID}/evaluations")

    assert (response.status_code, response.json()["code"]) == (404, "no_such_game")


def test_evaluating_an_unknown_game_is_404(api: AppClient) -> None:
    response = api.post(f"/api/games/{UNKNOWN_ID}/evaluations", json=FEW_NODES)

    assert (response.status_code, response.json()["code"]) == (404, "no_such_game")


def test_settings_without_a_node_limit_are_refused(api: AppClient) -> None:
    game = start_game(api)

    response = api.post(f"/api/games/{game['id']}/evaluations", json={"nodes": 0, "hash_mb": 16})

    assert refused_fields(response) == [["body", "nodes"]]
