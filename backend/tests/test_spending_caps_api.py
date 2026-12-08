"""Spending caps through the HTTP API (#27, research design §9).

Before the worker claims a Game it checks that the spend so far plus a conservative estimate of
that Game stays within the Experiment's Spending cap and the global cap. If not, the Game stays
queued and ``GET /api/queue`` says why. The estimate's arithmetic is tested in the domain
(``test_spending.py``); the reads it uses at the repository port
(``test_game_repository_contract.py``).

The seeded v1 Experiment pits gpt-4.1-mini against Llama-3.3-70B-Instruct. Before either has
played, one Game between them is estimated at $4.5252 (``test_spending.py``).
"""

from collections.abc import Iterator
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from fakes import FakeModelClient, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.config import Settings
from kingsturn.main import AppDependencies, create_app
from test_game_queue_api import POLLS_THAT_CLAIM_NOTHING, queue_pairs, queue_status
from test_games_api import FOOLS_MATE, post_game, read_game, seeded, wait_until_over
from worker_polls import Polls


def app_client(database: Database, model: Any, polls: Polls, **settings: Any) -> TestClient:
    seed_slice_one(database)
    configured = Settings(game_poll_interval_seconds=0.01, **settings)
    dependencies = AppDependencies(database=database, model_client=model, worker_polled=polls)
    return TestClient(create_app(configured, dependencies))


@pytest.fixture
def fake() -> FakeModelClient:
    return FakeModelClient()


@pytest.fixture
def api(database: Database, fake: FakeModelClient, polls: Polls) -> Iterator[TestClient]:
    with app_client(database, fake, polls) as client:
        yield client


def set_experiment_cap(database: Database, experiment_id: str, cap: str) -> None:
    """There is no endpoint to change a cap yet (#27): the test sets the stored value."""
    with database.engine.begin() as connection:
        connection.execute(
            text("UPDATE experiments SET spending_cap_usd = :cap WHERE id = :id"),
            {"cap": Decimal(cap), "id": experiment_id},
        )


def test_a_game_that_would_exceed_the_experiment_cap_does_not_start_and_says_why(
    api: TestClient, database: Database, polls: Polls
) -> None:
    set_experiment_cap(database, seeded(api)["id"], "4.00")

    created = queue_pairs(api, 1)
    polled = polls.wait_for_more(POLLS_THAT_CLAIM_NOTHING)

    # The statuses first: a claimed Game would still be playing, so the polls would not have come.
    assert [read_game(api, game["id"])["status"] for game in created] == ["queued"] * 2
    assert polled, "the worker stopped polling"
    status = queue_status(api)
    assert (status["running"], status["queued"]) == (None, 2)
    assert status["held_reason"] == (
        "The Experiment's Spending cap would be exceeded: $0.00 spent + $4.53 estimated "
        "for the next Game > $4.00."
    )


EXPENSIVE_FOOLS_MATE = [submit_move(move, input_tokens=4_000_000) for move in FOOLS_MATE]
"""Fool's mate at 4M input tokens per call: White (gpt-4.1-mini) 2 x $1.60, Black (Llama) 2 x
$2.84, so the Game costs $8.88 (output: 20 tokens per call, under a cent in all)."""


def test_a_running_game_is_never_cut_off_by_a_cap(database: Database, polls: Polls) -> None:
    fake = FakeModelClient(EXPENSIVE_FOOLS_MATE)
    with app_client(database, fake, polls, global_spending_cap_usd=Decimal(5)) as api:
        game = wait_until_over(api, post_game(api)["id"])

        # Estimated at $4.53, it could start under the $5 cap; it overshot as it was played.
        assert (game["status"], game["result"], len(game["turns"])) == ("finished", "0-1", 4)
        assert Decimal(queue_status(api)["spend_usd"]) > 5


def test_reaching_the_global_cap_blocks_new_games_in_every_experiment(
    database: Database, polls: Polls
) -> None:
    fake = FakeModelClient(EXPENSIVE_FOOLS_MATE)
    with app_client(database, fake, polls, global_spending_cap_usd=Decimal(5)) as api:
        wait_until_over(api, post_game(api)["id"])  # $8.88 spent: past the $5 global cap

        later = [post_game(api)["id"], post_game(api, harness="native-bare-v2")["id"]]
        polled = polls.wait_for_more(POLLS_THAT_CLAIM_NOTHING)

        assert [read_game(api, game_id)["status"] for game_id in later] == ["queued"] * 2
        assert polled, "the worker stopped polling"
        assert queue_status(api)["held_reason"].startswith(
            "The global Spending cap would be exceeded: $8.88 spent + "
        )


def estimate(api: TestClient, pairs: int) -> dict[str, Any]:
    experiment = seeded(api)
    response = api.post(
        f"/api/experiments/{experiment['id']}/game-pairs/estimate", json={"pairs": pairs}
    )
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def test_the_estimate_for_game_pairs_is_returned_without_queueing_anything(
    api: TestClient,
) -> None:
    body = estimate(api, 2)

    assert body == {
        "games": 4,
        "estimate_usd": "18.100800",  # 4 Games x $4.5252: neither Agent has played yet
        "price_table_version": "v1",
        "experiment_spend_usd": "0",
        "experiment_cap_usd": "10.00",
        "global_spend_usd": "0",
        "global_cap_usd": "60",
        "within_caps": False,
    }
    assert queue_status(api)["queued"] == 0


def test_the_estimate_uses_the_measured_cost_per_turn_once_the_agents_have_played(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))
    wait_until_over(api, post_game(api)["id"])

    body = estimate(api, 1)

    # Per Turn: gpt-4.1-mini (100 x 0.40 + 20 x 1.60) / 1M = 0.000072, Llama 120 x 0.71 / 1M =
    # 0.0000852; x 1.5 x 60 per side: 0.00648 + 0.007668 = 0.014148 per Game, x 2 Games.
    assert Decimal(body["estimate_usd"]) == Decimal("0.028296")
    assert body["within_caps"] is True
