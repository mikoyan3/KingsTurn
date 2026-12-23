"""Where the credit went (#33): the Spending screen's and an Experiment's Cost tab's reads.

Two Games of Fool's mate are played by the worker with the fake Model against real PostgreSQL,
one in each seeded Experiment, gpt-4.1-mini (GPT) White and Llama Black. The fake replies with
100 input and 20 output tokens per model call, one call per Turn, so with Price table v1:

- GPT: 100 x $0.40/M + 20 x $1.60/M = $0.000072 per call, 2 calls per Game (f3, g4);
- Llama: 120 x $0.71/M = $0.0000852 per call, 2 calls per Game (e5, Qh4#);
- one Game: 2 x $0.000072 + 2 x $0.0000852 = $0.0003144; both: $0.0006288.

Every total is a sum of the stored model calls' costs, the same ones ``GET /api/games/{id}`` and
the queue status report, so the breakdowns add up to them.
"""

from collections.abc import Iterator
from decimal import Decimal
from typing import Any

import pytest

from app_client import (
    UNKNOWN_ID,
    AppClient,
    app_client,
    queue_pairs,
    queue_status,
    read_game,
    seeded,
    start_game,
    stop_after_current,
)
from fakes import FakeModelClient, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from known_games import FOOLS_MATE
from played_experiment import GPT, LLAMA

V1, V2 = "native-bare-v1", "native-bare-v2"
ONE_GAME = Decimal("0.0003144")


@pytest.fixture
def api(database: Database) -> Iterator[AppClient]:
    seed_slice_one(database)
    script = [submit_move(move) for move in (*FOOLS_MATE, *FOOLS_MATE)]
    with app_client(database, FakeModelClient(script)) as client:
        yield client


@pytest.fixture
def played(api: AppClient) -> AppClient:
    start_game(api, harness=V1)
    start_game(api, harness=V2)
    return api


def spending(api: AppClient) -> dict[str, Any]:
    response = api.get("/api/spending")
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def test_global_spend_is_shown_against_the_global_cap_by_experiment(played: AppClient) -> None:
    body = spending(played)

    assert Decimal(body["spend_usd"]) == 2 * ONE_GAME == Decimal(queue_status(played)["spend_usd"])
    assert Decimal(body["cap_usd"]) == 60
    assert body["price_table_version"] == "v2"
    by_name = {row["name"]: row for row in body["experiments"]}
    for harness in (V1, V2):
        experiment = seeded(played, harness)
        row = by_name[experiment["name"]]
        assert row["id"] == experiment["id"]
        assert Decimal(row["spend_usd"]) == ONE_GAME
        assert Decimal(row["spending_cap_usd"]) == 10


def test_global_spend_is_broken_down_by_model_most_spent_first(played: AppClient) -> None:
    body = spending(played)

    assert [
        (row["model"], Decimal(row["spend_usd"]), row["model_calls"], row["unpriced_model_calls"])
        for row in body["models"]
    ] == [
        (LLAMA, Decimal("0.0003408"), 4, 0),  # 4 x $0.0000852
        (GPT, Decimal("0.000288"), 4, 0),  # 4 x $0.000072
    ]
    assert sum(Decimal(row["spend_usd"]) for row in body["models"]) == Decimal(body["spend_usd"])


def test_global_spend_names_the_price_tables_its_calls_were_priced_with(
    played: AppClient,
) -> None:
    assert spending(played)["recorded_price_table_versions"] == ["v2"]


def cost(api: AppClient, experiment_id: str) -> dict[str, Any]:
    response = api.get(f"/api/experiments/{experiment_id}/cost")
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def test_the_cost_tab_shows_each_agents_spend_and_cost_per_move(played: AppClient) -> None:
    experiment = seeded(played, V1)
    body = cost(played, experiment["id"])

    assert Decimal(body["spend_usd"]) == ONE_GAME == Decimal(experiment["spend_usd"])
    assert Decimal(body["spending_cap_usd"]) == 10
    assert [
        (
            row["model"],
            Decimal(row["spend_usd"]),
            row["turns"],
            row["moves"],
            Decimal(row["cost_per_move_usd"]),
        )
        for row in body["agents"]
    ] == [
        (GPT, Decimal("0.000144"), 2, 2, Decimal("0.000072")),
        (LLAMA, Decimal("0.0001704"), 2, 2, Decimal("0.0000852")),
    ]
    assert [row["agent"]["id"] for row in body["agents"]] == [a["id"] for a in experiment["agents"]]


def test_the_cost_tab_shows_each_games_spend_matching_the_game(played: AppClient) -> None:
    experiment = seeded(played, V1)
    stop_after_current(played)
    queued = queue_pairs(played, 1)
    body = cost(played, experiment["id"])

    [finished, *rest] = body["games"]
    game = read_game(played, finished["id"])
    assert Decimal(finished["spend_usd"]) == Decimal(game["cost_usd"]) == ONE_GAME
    assert (finished["status"], finished["turns"], finished["moves"]) == ("finished", 4, 4)
    assert Decimal(finished["cost_per_move_usd"]) == ONE_GAME / 4
    assert finished["white_agent"]["name"] == game["white_agent"]["name"]
    assert [row["id"] for row in rest] == [g["id"] for g in queued]
    assert all(Decimal(row["spend_usd"]) == 0 and row["cost_per_move_usd"] is None for row in rest)


def test_the_cost_tab_totals_only_its_own_experiments_games(played: AppClient) -> None:
    experiment = seeded(played, V1)
    stop_after_current(played)
    queue_pairs(played, 1)

    body = cost(played, experiment["id"])

    assert sum(Decimal(row["spend_usd"]) for row in body["games"]) == Decimal(body["spend_usd"])
    assert Decimal(body["spend_usd"]) == ONE_GAME  # the other Experiment's Game is not in it
    assert Decimal(body["cost_per_move_usd"]) == ONE_GAME / 4


def test_the_cost_of_an_unknown_experiment_is_404(api: AppClient) -> None:
    response = api.get(f"/api/experiments/{UNKNOWN_ID}/cost")

    assert response.status_code == 404
    assert response.json()["code"] == "no_such_experiment"
