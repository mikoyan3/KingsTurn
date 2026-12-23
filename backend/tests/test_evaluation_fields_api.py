"""The Evaluation-set API names Evaluations ``evaluation``, never ``score`` (#169, #171).

The Score → Evaluation rename (CONTEXT.md: Evaluation, *Avoid:* "score") ran in three steps
(expand, migrate, contract), because the JSON is a public contract and the web and API deploy
separately: #169 added
``best_evaluation``, ``second_evaluation`` and ``evaluation_after`` beside the deprecated
``best_score``, ``second_score`` and ``score_after``; #170 moved the web app to the new names; #171
(the contract step) removed the old ones from the responses and the OpenAPI document.

A Game is played to its end with the fake Model (Fool's Mate) against real PostgreSQL, and the
worker evaluates it with the scripted fake Referee (``known_games.FOOLS_MATE_LINES``), so these
tests need no Stockfish.
"""

from collections.abc import Iterator
from typing import Any

import pytest

from app_client import AppClient, start_game, wait_until_evaluated
from kingsturn.adapters.persistence.database import Database
from played_experiment import fools_mate_client

REMOVED = ("best_score", "second_score", "score_after")


@pytest.fixture
def api(database: Database) -> Iterator[AppClient]:
    with fools_mate_client(database) as client:
        yield client


def evaluated_moves(api: AppClient, game_id: str) -> list[dict[str, Any]]:
    """The judged Moves of the Game's Evaluation set, once the worker has stored it."""
    wait_until_evaluated(api, game_id)
    response = api.get(f"/api/games/{game_id}/evaluations")
    assert response.status_code == 200, response.text
    [evaluation_set] = response.json()
    moves: list[dict[str, Any]] = evaluation_set["moves"]
    return moves


def test_no_judged_move_carries_a_score_field(api: AppClient) -> None:
    game = start_game(api)

    moves = evaluated_moves(api, game["id"])

    assert len(moves) == 4
    for move in moves:
        assert not set(REMOVED) & move.keys(), move["ply"]


def test_each_judged_move_carries_its_evaluations(api: AppClient) -> None:
    game = start_game(api)

    moves = evaluated_moves(api, game["id"])

    # 1. f3: the Referee preferred e4 (+30) and d4 (+25); after f3 Black stands at +60.
    first = moves[0]
    assert first["best_evaluation"] == {"centipawns": 30, "mate": None}
    assert first["second_evaluation"] == {"centipawns": 25, "mate": None}
    assert first["evaluation_after"] == {"centipawns": 60, "mate": None}
    # 2... Qh4# leaves White checkmated: mate 0 from White's view.
    assert moves[3]["evaluation_after"] == {"centipawns": None, "mate": 0}


def test_the_openapi_document_has_only_the_evaluation_fields(api: AppClient) -> None:
    schemas = api.get("/openapi.json").json()["components"]["schemas"]
    move = schemas["EvaluatedMoveResponse"]

    assert not set(REMOVED) & move["properties"].keys()
    assert not set(REMOVED) & set(move["required"])
    for field in ("best_evaluation", "second_evaluation", "evaluation_after"):
        assert not move["properties"][field].get("deprecated", False), field
