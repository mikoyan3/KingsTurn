"""An Experiment's Games through the HTTP API (#30): the Games tab of the Experiment detail screen.

Each Game is listed with its Agents, status and result, in the order the worker plays them; the
screen links each to the Game viewer by its id.
"""

from collections.abc import Iterator
from typing import Any

import pytest

from app_client import AppClient, app_client, queue_pairs, start_game
from fakes import FakeModelClient, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import EXPERIMENT_ID, V2_EXPERIMENT_ID, seed_slice_one
from known_games import FOOLS_MATE


@pytest.fixture
def fake() -> FakeModelClient:
    return FakeModelClient()


@pytest.fixture
def api(database: Database, fake: FakeModelClient) -> Iterator[AppClient]:
    seed_slice_one(database)
    with app_client(database, fake) as client:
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
    api.post("/api/queue/stop-after-current")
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
    assert games_of(api, V2_EXPERIMENT_ID) == []


def test_the_games_of_an_unknown_experiment_are_404(api: AppClient) -> None:
    response = api.get("/api/experiments/00000000-0000-4000-8000-0000000000ff/games")

    assert (response.status_code, response.json()["code"]) == (404, "no_such_experiment")
