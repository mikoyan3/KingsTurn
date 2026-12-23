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
from sqlalchemy import text

from app_client import (
    POLLS_THAT_CLAIM_NOTHING,
    UNKNOWN_ID,
    AppClient,
    app_client,
    post_game,
    queue_pairs,
    queue_status,
    read_game,
    seeded,
    stop_after_current,
    wait_until_over,
)
from fakes import FakeModelClient, GatedModelClient, submit_move
from kingsturn.adapters.http.dependencies import clock
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import AGENT_IDS, seed_slice_one
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.domain.opening_suite import OPENING_SUITE_V1
from known_games import FOOLS_MATE


def seeded_client(database: Database, model: ModelClient) -> AppClient:
    seed_slice_one(database)
    return app_client(database, model)


@pytest.fixture
def fake() -> FakeModelClient:
    return FakeModelClient()


@pytest.fixture
def api(database: Database, fake: FakeModelClient) -> Iterator[AppClient]:
    with seeded_client(database, fake) as client:
        yield client


def test_queueing_two_game_pairs_creates_four_games_with_colours_swapped_from_the_suite(
    api: AppClient,
) -> None:
    stop_after_current(api)  # nothing is played, so the Games are read exactly as queued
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
    api: AppClient,
) -> None:
    stop_after_current(api)
    first, second = seeded(api)["agents"]

    created = queue_pairs(api, 1)

    games = [read_game(api, game["id"]) for game in created]
    assert [(g["white_agent"]["id"], g["black_agent"]["id"]) for g in games] == [
        (first["id"], second["id"]),
        (second["id"], first["id"]),
    ]


def test_every_queued_game_gets_a_seed(api: AppClient) -> None:
    stop_after_current(api)

    games = [read_game(api, game["id"]) for game in queue_pairs(api, 1)]

    assert all(isinstance(game["seed"], int) for game in games)


def test_the_experiment_names_its_opening_suite(api: AppClient) -> None:
    assert seeded(api)["opening_suite"] == "v1"


@pytest.mark.parametrize(
    ("body", "code"),
    [
        pytest.param({"pairs": 0}, "validation_failed", id="no-pairs"),
        pytest.param(
            {"pairs": 1, "agent_ids": [UNKNOWN_ID]}, "agent_not_in_experiment", id="unknown-agent"
        ),
        pytest.param(
            {"pairs": 1, "agent_ids": [str(AGENT_IDS["gpt-4.1-mini"])] * 2},
            "cannot_schedule",
            id="agent-named-twice",
        ),
    ],
)
def test_a_request_the_queue_cannot_schedule_is_refused(
    api: AppClient, body: dict[str, Any], code: str
) -> None:
    experiment = seeded(api)

    response = api.post(f"/api/experiments/{experiment['id']}/game-pairs", json=body)

    assert (response.status_code, response.json()["code"]) == (422, code)
    assert queue_status(api)["queued"] == 0


def test_a_list_of_more_than_16_agents_is_refused(api: AppClient) -> None:
    experiment = seeded(api)
    agent_ids = [f"00000000-0000-4000-8000-{n:012d}" for n in range(17)]

    response = api.post(
        f"/api/experiments/{experiment['id']}/game-pairs", json={"pairs": 1, "agent_ids": agent_ids}
    )

    assert response.status_code == 422, response.text
    body = response.json()
    assert body["code"] == "validation_failed"
    assert [error["loc"] for error in body["errors"]] == [["body", "agent_ids"]]
    assert queue_status(api)["queued"] == 0


def test_an_experiment_naming_an_unknown_opening_suite_is_refused(
    api: AppClient, database: Database
) -> None:
    experiment = seeded(api)
    with database.engine.begin() as connection:
        connection.execute(
            text("UPDATE experiments SET opening_suite = 'v0' WHERE id = :id"),
            {"id": experiment["id"]},
        )

    response = api.post(f"/api/experiments/{experiment['id']}/game-pairs", json={"pairs": 1})

    assert (response.status_code, response.json()["code"]) == (422, "cannot_schedule")
    assert "v0" in response.json()["detail"]


def test_queueing_in_an_unknown_experiment_is_404(api: AppClient) -> None:
    response = api.post(f"/api/experiments/{UNKNOWN_ID}/game-pairs", json={"pairs": 1})

    assert (response.status_code, response.json()["code"]) == (404, "no_such_experiment")


def moment(served: str) -> datetime:
    """A served time, to compare as a time: as text, "26.5Z" sorts before "26Z"."""
    return datetime.fromisoformat(served)


FORFEIT_IN_ANY_POSITION = [submit_move("Ke8")] * 3
"""Three Illegal move attempts: White forfeits in any suite position (v1's limit is 3)."""


def test_games_run_one_at_a_time_in_queue_order(api: AppClient, fake: FakeModelClient) -> None:
    fake.add(*FORFEIT_IN_ANY_POSITION * 4)  # pair 2 starts from a suite position, not the start

    created = queue_pairs(api, 2)

    games = [wait_until_over(api, game["id"]) for game in created]
    assert [(game["status"], game["result"]) for game in games] == [("finished", "0-1")] * 4
    for earlier, later in itertools.pairwise(games):
        # Each Game began only after the one queued before it had ended.
        assert moment(earlier["finished_at"]) <= moment(later["started_at"])


def test_the_queue_status_names_the_running_game_and_counts_the_games_behind_it(
    database: Database,
) -> None:
    gated = GatedModelClient(FakeModelClient(submit_move(move) for move in FOOLS_MATE))
    with seeded_client(database, gated) as api:
        created = queue_pairs(api, 2)
        gated.wait_for_call()

        running = queue_status(api)

        assert running["running"]["id"] == created[0]["id"]
        assert running["queued"] == 3
        stop_after_current(api)
        gated.release(len(FOOLS_MATE))


def test_stop_after_current_finishes_the_running_game_and_leaves_the_rest_queued(
    database: Database,
) -> None:
    fake = FakeModelClient(submit_move(move) for move in FOOLS_MATE)
    gated = GatedModelClient(fake)
    with seeded_client(database, gated) as api:
        created = queue_pairs(api, 2)
        gated.wait_for_call()

        stop_after_current(api)
        gated.release(len(FOOLS_MATE))
        assert wait_until_over(api, created[0]["id"])["status"] == "finished"

        polled = api.polls.wait_for_more(POLLS_THAT_CLAIM_NOTHING)

        # The Games first: a claimed one would still be playing, so the polls would not have come.
        assert [read_game(api, g["id"])["status"] for g in created[1:]] == ["queued"] * 3
        assert polled, "the worker stopped polling"
        status = queue_status(api)
        assert (status["running"], status["queued"], status["stop_requested"]) == (None, 3, True)


def test_resume_lets_the_worker_claim_again(api: AppClient, fake: FakeModelClient) -> None:
    fake.add(*FORFEIT_IN_ANY_POSITION * 2)
    stop_after_current(api)
    assert queue_status(api)["stop_requested"] is True
    created = queue_pairs(api, 1)

    response = api.post("/api/queue/resume")

    assert response.status_code == 200
    assert response.json()["stop_requested"] is False
    assert [wait_until_over(api, game["id"])["status"] for game in created] == ["finished"] * 2


def test_the_queue_status_counts_the_spend_of_every_played_game(
    api: AppClient, fake: FakeModelClient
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
    api = seeded_client(database, fake)
    api.fastapi.dependency_overrides[clock] = lambda: lambda: QUEUED_AT
    with api:
        stop_after_current(api)  # nothing is claimed, so each Game keeps the time it was queued at

        single = post_game(api)
        pairs = queue_pairs(api, 1)

        for game in [single, *pairs]:
            assert read_game(api, game["id"])["started_at"] == "2026-03-14T15:09:26Z"
