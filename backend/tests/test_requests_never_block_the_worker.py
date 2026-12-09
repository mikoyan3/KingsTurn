"""API requests never block a Game in progress (#148, audit PY-9, seam 1).

The Game worker shares the API's event loop. A request that did synchronous database work on that
loop would stall the worker, and so the Game it plays, for as long as the database call takes.

Each test holds one request open inside a repository call (a gated wrapper around the real
PostgreSQL repository) and then waits for the worker to poll the queue a few more times. The worker
announces each poll (``AppDependencies.worker_polled``, counted by ``worker_polls.Polls``), so the
test waits on real polls and never sleeps: if the request blocked the loop, the polls would never
come and the wait would time out.

The gate replaces one repository provider through ``app.dependency_overrides`` (#150); the worker
has its own repository, so it is never held.
"""

import threading
from collections.abc import Callable, Iterator
from typing import Any
from uuid import uuid4

import pytest

from app_client import HARNESS_DRAFT_FIELDS, AppClient, app_client, post_game, wait_until_over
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
    SqlEvaluationRepository,
    SqlGameRepository,
)
from kingsturn.adapters.persistence.seed import seed_slice_one
from known_games import FOOLS_MATE, FOOLS_MATE_LINES
from worker_polls import POLL_TIMEOUT_SECONDS

TIMEOUT_SECONDS = POLL_TIMEOUT_SECONDS
POLLS_WHILE_HELD = 3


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
def model() -> FakeModelClient:
    """Plays only the Games a test lets the stopped queue release; unscripted until then."""
    return FakeModelClient()


@pytest.fixture
def api(database: Database, model: FakeModelClient) -> Iterator[AppClient]:
    seed_slice_one(database)
    with app_client(database, model, referee=FakeReferee(FOOLS_MATE_LINES)) as client:
        # A stopped queue is still polled, so the worker polls without playing a Game.
        assert client.post("/api/queue/stop-after-current").status_code == 200
        yield client


def gate(api: AppClient, provider: Callable[..., Any], inner: Any, method: str) -> Gated:
    """Serve the routes that ask ``provider`` a gated ``inner`` whose ``method`` waits."""
    gated = Gated(inner, method)
    api.fastapi.dependency_overrides[provider] = lambda: gated
    return gated


def assert_worker_polls_while_held[R](
    api: AppClient, gate: Gated, send: Callable[[AppClient], R]
) -> R:
    """Send a request that ``gate`` holds; return its response once the worker polled meanwhile."""
    responses: list[R] = []
    request = threading.Thread(target=lambda: responses.append(send(api)))
    request.start()
    try:
        assert gate.arrived.wait(TIMEOUT_SECONDS), "the request never reached the repository"
        assert api.polls.wait_for_more(POLLS_WHILE_HELD), "the worker stopped polling while held"
    finally:
        gate.release()
        request.join(TIMEOUT_SECONDS)
    [response] = responses
    return response


def test_the_worker_keeps_polling_while_a_game_is_being_queued(
    api: AppClient, database: Database
) -> None:
    [experiment, *_] = api.get("/api/experiments").json()
    white, black = experiment["agents"][0]["id"], experiment["agents"][1]["id"]
    held = gate(
        api,
        configuration_repository,
        SqlConfigurationRepository(database),
        "experiment_agent_ids",
    )

    response = assert_worker_polls_while_held(
        api,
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
    api: AppClient, database: Database
) -> None:
    [v1, _] = api.get("/api/harness-versions").json()
    held = gate(
        api,
        harness_version_repository,
        SqlConfigurationRepository(database),
        "get_harness_version",
    )
    draft = {field: v1[field] for field in HARNESS_DRAFT_FIELDS}

    response = assert_worker_polls_while_held(
        api,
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
    api: AppClient, database: Database
) -> None:
    # The light existence check (#164): an unknown Game's evaluation never reaches ``read_game``.
    held = gate(api, game_repository, SqlGameRepository(database), "game_status")

    response = assert_worker_polls_while_held(
        api, held, lambda client: client.post(f"/api/games/{uuid4()}/evaluations")
    )

    assert response.status_code == 404, response.text


def test_the_worker_keeps_polling_while_an_evaluation_is_being_stored(
    api: AppClient, model: FakeModelClient, database: Database
) -> None:
    model.add(*(submit_move(move) for move in FOOLS_MATE))
    game_id = post_game(api)["id"]
    assert api.post("/api/queue/resume").status_code == 200
    assert wait_until_over(api, game_id)["status"] == "finished"
    held = gate(api, evaluation_repository, SqlEvaluationRepository(database), "add_evaluation")

    response = assert_worker_polls_while_held(
        api, held, lambda client: client.post(f"/api/games/{game_id}/evaluations")
    )

    assert response.status_code == 201, response.text
