"""The Game queue through the HTTP API (#26): queue Game pairs, watch the queue, stop after a Game.

``POST /api/experiments/{id}/game-pairs`` queues Game pairs from the Experiment's Opening suite;
the app's worker plays them one at a time (ADR-0019). ``GET /api/queue`` is the status line's data,
and ``POST /api/queue/stop-after-current`` / ``POST /api/queue/resume`` its control. Which seats
are scheduled is tested in the domain (``test_game_pairs.py``); the stored queue order and the stop
flag at the repository port (``test_game_repository_contract.py``).
"""

import itertools
from collections.abc import Iterator
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from fakes import FakeModelClient, submit_move
from kingsturn.adapters.http.dependencies import clock
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.config import Settings
from kingsturn.domain.opening_suite import OPENING_SUITE_V1
from kingsturn.main import AppDependencies, create_app
from test_games_api import (
    FOOLS_MATE,
    GatedModelClient,
    post_game,
    read_game,
    seeded,
    wait_until_over,
)
from worker_polls import Polls

POLLS_THAT_CLAIM_NOTHING = 3
"""How many worker polls a test waits for before it checks that none of them claimed a Game."""


def app_client(database: Database, model: Any, polls: Polls) -> TestClient:
    seed_slice_one(database)
    settings = Settings(game_poll_interval_seconds=0.01)
    dependencies = AppDependencies(database=database, model_client=model, worker_polled=polls)
    return TestClient(create_app(settings, dependencies))


@pytest.fixture
def fake() -> FakeModelClient:
    return FakeModelClient()


@pytest.fixture
def api(database: Database, fake: FakeModelClient, polls: Polls) -> Iterator[TestClient]:
    with app_client(database, fake, polls) as client:
        yield client


def queue_pairs(api: TestClient, pairs: int, **body: Any) -> list[dict[str, Any]]:
    experiment = seeded(api)
    response = api.post(
        f"/api/experiments/{experiment['id']}/game-pairs", json={"pairs": pairs, **body}
    )
    assert response.status_code == 201, response.text
    games: list[dict[str, Any]] = response.json()["games"]
    return games


def queue_status(api: TestClient) -> dict[str, Any]:
    status: dict[str, Any] = api.get("/api/queue").json()
    return status


def stop(api: TestClient) -> None:
    assert api.post("/api/queue/stop-after-current").status_code == 200


def test_queueing_two_game_pairs_creates_four_games_with_colours_swapped_from_the_suite(
    api: TestClient,
) -> None:
    stop(api)  # nothing is played, so the Games are read exactly as queued
    first, second = seeded(api)["agents"]

    created = queue_pairs(api, 2, agent_ids=[first["id"], second["id"]])

    games = [read_game(api, game["id"]) for game in created]
    assert [game["status"] for game in games] == ["queued"] * 4
    assert [(g["white_agent"]["id"], g["black_agent"]["id"]) for g in games] == [
        (first["id"], second["id"]),
        (second["id"], first["id"]),
    ] * 2
    one, two = OPENING_SUITE_V1.positions[:2]
    assert [game["start_fen"] for game in games] == [one.fen, one.fen, two.fen, two.fen]


def test_without_agents_named_every_pairing_of_the_experiments_agents_is_queued(
    api: TestClient,
) -> None:
    stop(api)
    first, second = seeded(api)["agents"]

    created = queue_pairs(api, 1)

    games = [read_game(api, game["id"]) for game in created]
    assert [(g["white_agent"]["id"], g["black_agent"]["id"]) for g in games] == [
        (first["id"], second["id"]),
        (second["id"], first["id"]),
    ]


def test_every_queued_game_gets_a_seed(api: TestClient) -> None:
    stop(api)

    games = [read_game(api, game["id"]) for game in queue_pairs(api, 1)]

    assert all(isinstance(game["seed"], int) for game in games)


def test_the_experiment_names_its_opening_suite(api: TestClient) -> None:
    assert seeded(api)["opening_suite"] == "v1"


@pytest.mark.parametrize(
    ("body", "status"),
    [
        ({"pairs": 0}, 422),
        ({"pairs": 1, "agent_ids": ["00000000-0000-4000-8000-000000000999"]}, 422),
        ({"pairs": 1, "agent_ids": ["00000000-0000-4000-8000-000000000201"] * 2}, 422),
    ],
)
def test_a_request_the_queue_cannot_schedule_is_refused(
    api: TestClient, body: dict[str, Any], status: int
) -> None:
    experiment = seeded(api)

    response = api.post(f"/api/experiments/{experiment['id']}/game-pairs", json=body)

    assert response.status_code == status, response.text
    assert queue_status(api)["queued"] == 0


def test_an_experiment_naming_an_unknown_opening_suite_is_refused(
    api: TestClient, database: Database
) -> None:
    experiment = seeded(api)
    with database.engine.begin() as connection:
        connection.execute(
            text("UPDATE experiments SET opening_suite = 'v0' WHERE id = :id"),
            {"id": experiment["id"]},
        )

    response = api.post(f"/api/experiments/{experiment['id']}/game-pairs", json={"pairs": 1})

    assert response.status_code == 422
    assert "v0" in response.json()["detail"]


def test_queueing_in_an_unknown_experiment_is_404(api: TestClient) -> None:
    response = api.post(
        "/api/experiments/00000000-0000-4000-8000-000000000999/game-pairs", json={"pairs": 1}
    )

    assert response.status_code == 404


FORFEIT_IN_ANY_POSITION = [submit_move("Ke8")] * 3
"""Three Illegal move attempts: White forfeits in any suite position (v1's limit is 3)."""


def test_games_run_one_at_a_time_in_queue_order(api: TestClient, fake: FakeModelClient) -> None:
    fake.add(*FORFEIT_IN_ANY_POSITION * 4)  # pair 2 starts from a suite position, not the start

    created = queue_pairs(api, 2)

    games = [wait_until_over(api, game["id"]) for game in created]
    assert [(game["status"], game["result"]) for game in games] == [("finished", "0-1")] * 4
    for earlier, later in itertools.pairwise(games):
        # Each Game began only after the one queued before it had ended.
        assert earlier["finished_at"] <= later["started_at"]


def test_stop_after_current_finishes_the_running_game_and_leaves_the_rest_queued(
    database: Database, polls: Polls
) -> None:
    fake = FakeModelClient(submit_move(move) for move in FOOLS_MATE)
    gated = GatedModelClient(fake)
    with app_client(database, gated, polls) as api:
        created = queue_pairs(api, 2)
        gated.wait_for_call()
        running = queue_status(api)
        assert running["running"]["id"] == created[0]["id"]
        assert running["queued"] == 3

        stop(api)
        gated.release(len(FOOLS_MATE))
        assert wait_until_over(api, created[0]["id"])["status"] == "finished"

        polled = polls.wait_for_more(POLLS_THAT_CLAIM_NOTHING)

        # The Games first: a claimed one would still be playing, so the polls would not have come.
        assert [read_game(api, g["id"])["status"] for g in created[1:]] == ["queued"] * 3
        assert polled, "the worker stopped polling"
        status = queue_status(api)
        assert (status["running"], status["queued"], status["stop_requested"]) == (None, 3, True)


def test_resume_lets_the_worker_claim_again(api: TestClient) -> None:
    stop(api)
    assert queue_status(api)["stop_requested"] is True

    response = api.post("/api/queue/resume")

    assert response.status_code == 200
    assert response.json()["stop_requested"] is False


def test_the_queue_status_counts_the_spend_of_every_played_game(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE * 2))

    games = [wait_until_over(api, game["id"]) for game in queue_pairs(api, 1)]

    status = queue_status(api)
    assert (status["running"], status["queued"]) == (None, 0)
    assert Decimal(status["spend_usd"]) == sum(Decimal(game["cost_usd"]) for game in games) > 0


QUEUED_AT = datetime(2026, 3, 14, 15, 9, 26, tzinfo=UTC)


def test_a_queued_game_is_timestamped_by_the_injected_clock(
    database: Database, fake: FakeModelClient
) -> None:
    seed_slice_one(database)
    app = create_app(
        Settings(game_poll_interval_seconds=0.01),
        AppDependencies(database=database, model_client=fake),
    )
    app.dependency_overrides[clock] = lambda: lambda: QUEUED_AT
    with TestClient(app) as api:
        stop(api)  # nothing is claimed, so each Game keeps the time it was queued at

        single = post_game(api)
        [*pairs] = queue_pairs(api, 1)

        for game in [single, *pairs]:
            assert read_game(api, game["id"])["started_at"] == "2026-03-14T15:09:26Z"
