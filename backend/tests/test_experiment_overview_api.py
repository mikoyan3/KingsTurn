"""An Experiment at a glance (#30, product design §2): its Games by status, spend and status.

The Experiments list and the Experiment detail screen show, for each Experiment, how many of its
Games are queued, running, finished and aborted, what they have cost so far against its Spending
cap, and its Experiment status: ``new`` (no Games yet), ``active`` (a Game is queued or running)
or ``idle`` (Games played, none waiting).
"""

from collections.abc import Iterator
from decimal import Decimal
from typing import Any

import pytest

from app_client import AppClient, app_client, queue_pairs, start_game
from fakes import FakeModelClient, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import EXPERIMENT_ID, V2_EXPERIMENT_ID, seed_slice_one
from known_games import FOOLS_MATE

NO_GAMES = {"queued": 0, "running": 0, "finished": 0, "aborted": 0}


@pytest.fixture
def fake() -> FakeModelClient:
    return FakeModelClient()


@pytest.fixture
def api(database: Database, fake: FakeModelClient) -> Iterator[AppClient]:
    seed_slice_one(database)
    with app_client(database, fake) as client:
        yield client


def listed(api: AppClient, experiment_id: object) -> dict[str, Any]:
    experiments: list[dict[str, Any]] = api.get("/api/experiments").json()
    [experiment] = [e for e in experiments if e["id"] == str(experiment_id)]
    return experiment


def one(api: AppClient, experiment_id: object) -> dict[str, Any]:
    response = api.get(f"/api/experiments/{experiment_id}")
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def test_an_experiment_without_games_is_new_and_has_spent_nothing(api: AppClient) -> None:
    for experiment in (listed(api, V2_EXPERIMENT_ID), one(api, V2_EXPERIMENT_ID)):
        assert experiment["games"] == NO_GAMES
        assert Decimal(experiment["spend_usd"]) == 0
        assert experiment["status"] == "new"


def test_after_a_played_game_it_is_idle_and_its_spend_is_the_games_cost(
    api: AppClient, fake: FakeModelClient
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))

    game = start_game(api)

    for experiment in (listed(api, EXPERIMENT_ID), one(api, EXPERIMENT_ID)):
        assert experiment["games"] == {**NO_GAMES, "finished": 1}
        assert Decimal(experiment["spend_usd"]) == Decimal(game["cost_usd"]) > 0
        assert experiment["status"] == "idle"
    assert listed(api, V2_EXPERIMENT_ID)["status"] == "new"


def test_with_games_waiting_it_is_active(api: AppClient) -> None:
    api.post("/api/queue/stop-after-current")

    queue_pairs(api, 1)

    for experiment in (listed(api, EXPERIMENT_ID), one(api, EXPERIMENT_ID)):
        assert experiment["games"] == {**NO_GAMES, "queued": 2}
        assert experiment["status"] == "active"


def test_an_unknown_experiment_is_404(api: AppClient) -> None:
    response = api.get("/api/experiments/00000000-0000-4000-8000-0000000000ff")

    assert (response.status_code, response.json()["code"]) == (404, "no_such_experiment")
