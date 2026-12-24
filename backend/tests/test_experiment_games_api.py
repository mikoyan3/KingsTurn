"""An Experiment's Games through the HTTP API (#30, #217): the Games tile of the Experiment screen.

Each Game is listed with its Agents, status and result, in the order the worker plays them; the
screen links each to the Game viewer by its id. For the mini matches it also has its position, how
it ended, its Game pair, each side's Accuracy and White's Winning chances after each Move.
"""

from collections.abc import Iterator
from dataclasses import replace
from datetime import timedelta
from typing import Any
from uuid import UUID, uuid4

import chess
import pytest

from app_client import (
    UNKNOWN_ID,
    AppClient,
    app_client,
    queue_pairs,
    start_game,
    stop_after_current,
)
from fakes import FakeModelClient, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories.evaluations import SqlEvaluationRepository
from kingsturn.adapters.persistence.seed import EXPERIMENT_ID, V2_EXPERIMENT_ID, seed_slice_one
from kingsturn.application.ports.model_client import ProviderUnavailable
from known_games import FOOLS_MATE, FOOLS_MATE_UCI, fen_after
from played_experiment import GPT, LLAMA, play_three_games, three_games_client

FOOLS_MATE_CHANCES = [-0.1100, -0.0918, -1.0, -1.0]
"""White's Winning chances after each Move of Fool's mate, by hand from the scripted lines:
tanh(0.00184104 x centipawns) of -60 and -50, then Black mates."""


@pytest.fixture
def fake() -> FakeModelClient:
    return FakeModelClient()


@pytest.fixture
def api(database: Database, fake: FakeModelClient) -> Iterator[AppClient]:
    seed_slice_one(database)
    with app_client(database, fake) as client:
        yield client


@pytest.fixture
def judged_api(database: Database) -> Iterator[AppClient]:
    """The three Games of ``played_experiment.py``, played and judged."""
    with three_games_client(database) as client:
        play_three_games(client)
        yield client


def games_of(api: AppClient, experiment_id: object) -> list[dict[str, Any]]:
    response = api.get(f"/api/experiments/{experiment_id}/games")
    assert response.status_code == 200, response.text
    games: list[dict[str, Any]] = response.json()
    return games


def test_the_games_are_listed_in_play_order_with_agents_status_and_result(
    api: AppClient, fake: FakeModelClient
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))
    played = start_game(api)
    stop_after_current(api)
    queued = queue_pairs(api, 1)

    listed = games_of(api, EXPERIMENT_ID)

    assert [game["id"] for game in listed] == [played["id"], *(game["id"] for game in queued)]
    first, second, third = listed
    assert first["status"] == "finished"
    assert first["result"] == "0-1"
    assert first["termination"] == "checkmate"
    assert first["white_agent"]["name"] == "gpt-4.1-mini · native-bare-v1"
    assert first["black_agent"]["name"] == "Llama-3.3-70B-Instruct · native-bare-v1"
    assert (second["status"], second["result"]) == ("queued", None)
    assert second["white_agent"]["id"] == third["black_agent"]["id"]  # a Game pair


def test_an_experiment_does_not_list_the_games_of_another(
    api: AppClient, fake: FakeModelClient
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))
    start_game(api)
    stop_after_current(api)
    queue_pairs(api, 1)

    assert games_of(api, V2_EXPERIMENT_ID) == []


def test_the_games_of_an_unknown_experiment_are_404(api: AppClient) -> None:
    response = api.get(f"/api/experiments/{UNKNOWN_ID}/games")

    assert (response.status_code, response.json()["code"]) == (404, "no_such_experiment")


def test_two_neighbouring_games_with_swapped_agents_are_a_pair(judged_api: AppClient) -> None:
    listed = games_of(judged_api, EXPERIMENT_ID)

    assert [game["pair"] for game in listed] == [1, 1, None]
    assert [game["white_agent"]["model"] for game in listed] == [GPT, LLAMA, LLAMA]
    assert [game["black_agent"]["model"] for game in listed] == [LLAMA, GPT, GPT]


def test_a_pair_split_over_two_pages_keeps_its_number(api: AppClient) -> None:
    stop_after_current(api)
    queue_pairs(api, 2)

    first = api.get(f"/api/experiments/{EXPERIMENT_ID}/games?limit=3")
    second = api.get(first.links["next"]["url"])

    assert [game["pair"] for game in first.json()] == [1, 1, 2]
    assert [game["pair"] for game in second.json()] == [2]


def test_a_judged_game_has_its_final_position_accuracies_and_winning_chances(
    judged_api: AppClient,
) -> None:
    mate = games_of(judged_api, EXPERIMENT_ID)[0]

    assert mate["fen"] == fen_after(*FOOLS_MATE_UCI)
    assert (mate["termination"], mate["forfeit_reason"]) == ("checkmate", None)
    assert mate["winning_chances"] == pytest.approx(FOOLS_MATE_CHANCES, abs=0.0001)
    # By hand from Lichess's formula: f3 69.84 and g4 12.12 for White, e5 96.99 and Qh4# 100.
    assert mate["white_accuracy"] == pytest.approx(40.98, abs=0.01)
    assert mate["black_accuracy"] == pytest.approx(98.49, abs=0.01)


def test_a_forfeited_game_says_why_and_ends_where_the_forfeiting_side_was_to_move(
    judged_api: AppClient,
) -> None:
    forfeit = games_of(judged_api, EXPERIMENT_ID)[2]

    assert forfeit["fen"] == fen_after("f2f3")
    assert (forfeit["termination"], forfeit["forfeit_reason"]) == ("forfeit", "illegal_move_limit")
    assert forfeit["winning_chances"] == pytest.approx(FOOLS_MATE_CHANCES[:1], abs=0.0001)
    assert forfeit["white_accuracy"] == pytest.approx(69.84, abs=0.01)
    assert forfeit["black_accuracy"] is None  # it made no Move


def test_accuracy_and_winning_chances_come_from_the_oldest_evaluation_set(
    judged_api: AppClient, database: Database
) -> None:
    game_id = UUID(games_of(judged_api, EXPERIMENT_ID)[0]["id"])
    evaluations = SqlEvaluationRepository(database)
    [first] = evaluations.evaluations(game_id)

    def add_set_without_moves(after: timedelta) -> None:
        evaluated_at = first.evaluated_at + after
        evaluations.add_evaluation(
            game_id, replace(first, id=uuid4(), moves=(), evaluated_at=evaluated_at)
        )

    add_set_without_moves(timedelta(hours=1))
    assert len(games_of(judged_api, EXPERIMENT_ID)[0]["winning_chances"]) == len(FOOLS_MATE)

    add_set_without_moves(timedelta(hours=-1))
    rejudged = games_of(judged_api, EXPERIMENT_ID)[0]
    assert (rejudged["winning_chances"], rejudged["white_accuracy"]) == ([], None)


def test_an_unjudged_game_has_its_position_but_no_accuracy_or_winning_chances(
    api: AppClient, fake: FakeModelClient
) -> None:
    fake.add(submit_move("f3"), ProviderUnavailable("down"))
    start_game(api)
    stop_after_current(api)
    queue_pairs(api, 1)

    aborted, queued, _ = games_of(api, EXPERIMENT_ID)

    assert (aborted["status"], aborted["fen"]) == ("aborted", fen_after("f2f3"))
    assert (queued["status"], queued["fen"]) == ("queued", chess.STARTING_FEN)
    for game in (aborted, queued):
        assert game["white_accuracy"] is None
        assert game["black_accuracy"] is None
        assert game["winning_chances"] is None
