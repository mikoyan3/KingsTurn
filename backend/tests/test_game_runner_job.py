"""The Game runner job's entry point (#35): what one Container Apps Job execution does, end to end.

The API queues a Game with its in-process worker off, as in Azure; the runner, a separate process
there, plays it from the database alone.
"""

import asyncio
import logging
from collections.abc import Iterator

import pytest

from app_client import (
    POLLS_THAT_CLAIM_NOTHING,
    app_client,
    fast_settings,
    post_game,
    queue_status,
    read_game,
)
from fakes import FakeModelClient, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.adapters.persistence.worker_lock import SqlWorkerLock
from kingsturn.composition import AppDependencies
from kingsturn.config import Settings
from kingsturn.runner import run
from known_games import FOOLS_MATE


@pytest.fixture
def active_worker(database: Database) -> Iterator[None]:
    """Another Game worker holds the worker lock for the length of the test."""
    lock = SqlWorkerLock(database)
    assert lock.hold()
    yield
    lock.release()


def test_a_game_the_api_queued_is_played_by_the_runner(database: Database) -> None:
    seed_slice_one(database)
    api_model = FakeModelClient()
    runner_model = FakeModelClient(submit_move(m) for m in FOOLS_MATE)

    with app_client(database, api_model, settings=fast_settings(game_worker_enabled=False)) as api:
        game_id = post_game(api)["id"]

        exit_code = asyncio.run(
            run(Settings(), AppDependencies(database=database, model_client=runner_model))
        )

        assert exit_code == 0
        assert read_game(api, game_id)["status"] == "finished"
        assert queue_status(api)["queued"] == 0
    assert api_model.requests == []  # a worker in the API would also have kept the lock


@pytest.mark.usefixtures("active_worker")
def test_the_runner_leaves_the_queue_to_a_worker_that_is_already_active(
    database: Database,
) -> None:
    seed_slice_one(database)
    model = FakeModelClient(submit_move(m) for m in FOOLS_MATE)

    with app_client(database, model, settings=fast_settings(game_worker_enabled=False)) as api:
        game_id = post_game(api)["id"]

        exit_code = asyncio.run(
            run(Settings(), AppDependencies(database=database, model_client=model))
        )

        assert exit_code == 0
        assert read_game(api, game_id)["status"] == "queued"


@pytest.mark.usefixtures("active_worker")
def test_the_apis_own_worker_waits_for_an_active_worker(database: Database) -> None:
    seed_slice_one(database)

    with app_client(database, FakeModelClient(submit_move(m) for m in FOOLS_MATE)) as api:
        game_id = post_game(api)["id"]
        assert api.polls.wait_for_more(POLLS_THAT_CLAIM_NOTHING)

        assert read_game(api, game_id)["status"] == "queued"


@pytest.mark.parametrize("missing", ["database", "model client"])
def test_a_runner_that_cannot_play_fails_and_says_what_is_missing(
    database: Database, missing: str, caplog: pytest.LogCaptureFixture
) -> None:
    dependencies = (
        AppDependencies(model_client=FakeModelClient())
        if missing == "database"
        else AppDependencies(database=database)
    )

    with caplog.at_level(logging.ERROR):
        assert asyncio.run(run(Settings(), dependencies)) == 1

    assert "KINGSTURN_DATABASE_URL" in caplog.text
    assert "KINGSTURN_FOUNDRY_ENDPOINT" in caplog.text
