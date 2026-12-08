"""API requests never block a Game in progress (#148, audit PY-9, seam 1).

The Game worker shares the API's event loop. A request that did synchronous database work on that
loop would stall the worker, and so the Game it plays, for as long as the database call takes.

Each test holds one request open inside a repository call (a gated wrapper around the real
PostgreSQL repository) and then waits for the worker to poll the queue a few more times. The worker
announces each poll (``AppDependencies.worker_polled``), so the test waits on real polls and never
sleeps: if the request blocked the loop, the polls would never come and the wait would time out.

The gate replaces one repository provider through ``app.dependency_overrides`` (#150); the worker
has its own repository, so it is never held.
"""

import threading
from collections.abc import Callable, Iterator
from typing import Any
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from fakes import FakeModelClient, FakeReferee, submit_move
from kingsturn.adapters.http.dependencies import (
    configuration_repository,
    evaluation_repository,
    game_repository,
    harness_version_repository,
)
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import (
    SqlConfigurationRepository,
    SqlGameRepository,
)
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.config import Settings
from kingsturn.main import AppDependencies, create_app
from test_game_evaluation import FOOLS_MATE_LINES
from test_games_api import FOOLS_MATE, post_game, wait_until_over

TIMEOUT_SECONDS = 10
POLLS_WHILE_HELD = 3


class Polls:
    """Counts the worker's polls; a test waits for a number of polls after a given moment."""

    def __init__(self) -> None:
        self._count = 0
        self._changed = threading.Condition()

    def __call__(self) -> None:
        with self._changed:
            self._count += 1
            self._changed.notify_all()

    def wait_for_more(self, polls: int) -> bool:
        """Whether the worker polled ``polls`` more times within the timeout."""
        with self._changed:
            target = self._count + polls
            return self._changed.wait_for(lambda: self._count >= target, TIMEOUT_SECONDS)


class Gated:
    """Wraps a repository; one method waits, wherever it is called from, until ``release()``."""

    def __init__(self, inner: Any, method: str) -> None:
        self._inner = inner
        self._method = method
        self.arrived = threading.Event()
        self._released = threading.Event()

    def release(self) -> None:
        self._released.set()

    def __getattr__(self, name: str) -> Any:
        attribute = getattr(self._inner, name)
        if name != self._method:
            return attribute

        def gated(*args: Any, **kwargs: Any) -> Any:
            self.arrived.set()
            assert self._released.wait(2 * TIMEOUT_SECONDS), "never released"
            return attribute(*args, **kwargs)

        return gated


@pytest.fixture
def polls() -> Polls:
    return Polls()


@pytest.fixture
def model() -> FakeModelClient:
    """Plays only the Games a test lets the stopped queue release; unscripted until then."""
    return FakeModelClient()


@pytest.fixture
def app(database: Database, polls: Polls, model: FakeModelClient) -> FastAPI:
    seed_slice_one(database)
    dependencies = AppDependencies(
        database=database,
        model_client=model,
        referee=FakeReferee(FOOLS_MATE_LINES),
        worker_polled=polls,
    )
    return create_app(Settings(game_poll_interval_seconds=0.01), dependencies)


@pytest.fixture
def api(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as client:
        # A stopped queue is still polled, so the worker polls without playing a Game.
        assert client.post("/api/queue/stop-after-current").status_code == 200
        yield client


def gate(app: FastAPI, provider: Callable[..., Any], inner: Any, method: str) -> Gated:
    """Serve the routes that ask ``provider`` a gated ``inner`` whose ``method`` waits."""
    gated = Gated(inner, method)
    app.dependency_overrides[provider] = lambda: gated
    return gated


def assert_worker_polls_while_held[R](
    api: TestClient, polls: Polls, gate: Gated, send: Callable[[TestClient], R]
) -> R:
    """Send a request that ``gate`` holds; return its response once the worker polled meanwhile."""
    responses: list[R] = []
    request = threading.Thread(target=lambda: responses.append(send(api)))
    request.start()
    try:
        assert gate.arrived.wait(TIMEOUT_SECONDS), "the request never reached the repository"
        assert polls.wait_for_more(POLLS_WHILE_HELD), "the worker stopped polling while held"
    finally:
        gate.release()
        request.join(TIMEOUT_SECONDS)
    [response] = responses
    return response


def test_the_worker_keeps_polling_while_a_game_is_being_queued(
    app: FastAPI, api: TestClient, polls: Polls, database: Database
) -> None:
    [experiment, *_] = api.get("/api/experiments").json()
    white, black = experiment["agents"][0]["id"], experiment["agents"][1]["id"]
    held = gate(
        app,
        configuration_repository,
        SqlConfigurationRepository(database),
        "experiment_agent_ids",
    )

    response = assert_worker_polls_while_held(
        api,
        polls,
        held,
        lambda client: client.post(
            "/api/games",
            json={
                "experiment_id": experiment["id"],
                "white_agent_id": white,
                "black_agent_id": black,
            },
        ),
    )

    assert response.status_code == 201, response.text


def test_the_worker_keeps_polling_while_a_harness_version_is_being_created(
    app: FastAPI, api: TestClient, polls: Polls, database: Database
) -> None:
    [v1, _] = api.get("/api/harness-versions").json()
    held = gate(
        app,
        harness_version_repository,
        SqlConfigurationRepository(database),
        "get_harness_version",
    )
    fields = [
        "system_prompt",
        "turn_message_template",
        "no_tool_call_reminder",
        "tool_set",
        "tool_call_protocol",
        "temperature",
        "reasoning_effort",
        "turn_budget",
    ]
    draft = {field: v1[field] for field in fields}

    response = assert_worker_polls_while_held(
        api,
        polls,
        held,
        lambda client: client.post(
            "/api/harness-versions",
            json={
                **draft,
                "name": "native-bare-v3",
                "based_on_id": v1["id"],
                "change_note": "A copy, made while the worker plays.",
            },
        ),
    )

    assert response.status_code == 201, response.text


def test_the_worker_keeps_polling_while_an_evaluation_request_looks_up_its_game(
    app: FastAPI, api: TestClient, polls: Polls, database: Database
) -> None:
    held = gate(app, game_repository, SqlGameRepository(database), "read_game")

    response = assert_worker_polls_while_held(
        api, polls, held, lambda client: client.post(f"/api/games/{uuid4()}/evaluations")
    )

    assert response.status_code == 404, response.text


def test_the_worker_keeps_polling_while_an_evaluation_is_being_stored(
    app: FastAPI, api: TestClient, polls: Polls, model: FakeModelClient, database: Database
) -> None:
    model.add(*(submit_move(move) for move in FOOLS_MATE))
    game_id = post_game(api)["id"]
    assert api.post("/api/queue/resume").status_code == 200
    assert wait_until_over(api, game_id)["status"] == "finished"
    held = gate(app, evaluation_repository, SqlGameRepository(database), "add_evaluation")

    response = assert_worker_polls_while_held(
        api, polls, held, lambda client: client.post(f"/api/games/{game_id}/evaluations")
    )

    assert response.status_code == 201, response.text
