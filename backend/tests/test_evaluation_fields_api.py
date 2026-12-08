"""The Evaluation-set API names Evaluations ``evaluation`` beside the deprecated ``score`` (#169).

The expand step of the Score → Evaluation rename (CONTEXT.md: Evaluation, *Avoid:* "score"). The
JSON is a public contract and the web and API deploy separately, so every judged Move carries the
new ``best_evaluation``, ``second_evaluation`` and ``evaluation_after`` beside the old
``best_score``, ``second_score`` and ``score_after`` with equal values, and the OpenAPI document
marks the old ones deprecated. #171 removes them once the frontend reads the new names (#170).

A Game is played to its end with the fake Model (Fool's Mate) against real PostgreSQL, and the
worker evaluates it with the scripted fake Referee (``known_games.FOOLS_MATE_LINES``), so these
tests need no Stockfish.
"""

from collections.abc import Iterator
from typing import Any

import pytest

from app_client import AppClient, app_client, start_game
from fakes import FakeModelClient, FakeReferee, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from known_games import FOOLS_MATE, FOOLS_MATE_LINES

RENAMED = {
    "best_score": "best_evaluation",
    "second_score": "second_evaluation",
    "score_after": "evaluation_after",
}


@pytest.fixture
def api(database: Database) -> Iterator[AppClient]:
    seed_slice_one(database)
    with app_client(
        database,
        FakeModelClient(submit_move(move) for move in FOOLS_MATE),
        referee=FakeReferee(FOOLS_MATE_LINES),
    ) as client:
        yield client


def evaluated_moves(api: AppClient, game_id: str) -> list[dict[str, Any]]:
    """The judged Moves of the Game's Evaluation set, once the worker has stored it."""
    response = api.get(f"/api/games/{game_id}/evaluations")
    assert response.status_code == 200, response.text
    if not response.json():
        assert api.polls.wait_for_more(2), "the worker stopped polling"
        response = api.get(f"/api/games/{game_id}/evaluations")
    [evaluation_set] = response.json()
    moves: list[dict[str, Any]] = evaluation_set["moves"]
    return moves


def test_every_judged_move_carries_the_evaluation_fields_beside_the_score_fields(
    api: AppClient,
) -> None:
    game = start_game(api)

    moves = evaluated_moves(api, game["id"])

    assert len(moves) == 4
    for move in moves:
        for old, new in RENAMED.items():
            assert move[new] == move[old], (move["ply"], new)
    # 1. f3: the Referee preferred e4 (+30) and d4 (+25); after f3 Black stands at +60.
    first = moves[0]
    assert first["best_evaluation"] == {"centipawns": 30, "mate": None}
    assert first["second_evaluation"] == {"centipawns": 25, "mate": None}
    assert first["evaluation_after"] == {"centipawns": 60, "mate": None}
    # 2... Qh4# leaves White checkmated: mate 0 from White's view.
    assert moves[3]["evaluation_after"] == {"centipawns": None, "mate": 0}


def test_the_openapi_document_marks_the_score_fields_deprecated(api: AppClient) -> None:
    schemas = api.get("/openapi.json").json()["components"]["schemas"]
    move = schemas["EvaluatedMoveResponse"]["properties"]

    for old, new in RENAMED.items():
        assert move[old].get("deprecated") is True, old
        assert not move[new].get("deprecated", False), new
