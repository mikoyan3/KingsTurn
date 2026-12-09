"""The app as the API tests use it: one builder, and the requests the tests share (#162).

``app_client`` is the one place the API tests build the app. It wires a ``Polls`` counter into the
Game worker (``AppDependencies.worker_polled``, #148), so every wait here is on the worker's real
polls or on state the API serves, never on the clock (#160, #162):

- ``wait_until_over`` reads the Game again after each worker poll. The worker announces a poll only
  once its claim attempt has returned, Game played or not, so the read after the poll that played
  the Game sees it over.
- A test that must show the worker did *not* claim a Game waits for ``POLLS_THAT_CLAIM_NOTHING``
  more polls (``api.polls.wait_for_more``) and then looks.
"""

import time
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient

from kingsturn.adapters.persistence.database import Database
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.composition import AppDependencies
from kingsturn.config import Settings
from kingsturn.main import create_app
from worker_polls import POLL_TIMEOUT_SECONDS, Polls

FAST_POLL_SECONDS = 0.01
"""How long the tests' worker waits between polls of an empty queue."""
POLLS_THAT_CLAIM_NOTHING = 3
"""How many worker polls a test waits for before it checks that none of them claimed a Game."""
OVER_TIMEOUT_SECONDS = POLL_TIMEOUT_SECONDS
"""A bound only: a Game the fake Model plays is over in milliseconds."""

HARNESS_DRAFT_FIELDS = (
    "system_prompt",
    "turn_message_template",
    "no_tool_call_reminder",
    "tool_set",
    "tool_call_protocol",
    "temperature",
    "reasoning_effort",
    "turn_budget",
)
"""The fields of a served Harness version that a new version's request repeats."""


class AppClient(TestClient):
    """A test client of the KingsTurn app that knows its app and counts its worker's polls."""

    def __init__(self, app: FastAPI, polls: Polls) -> None:
        super().__init__(app)
        self.fastapi = app
        """The app itself, e.g. for ``dependency_overrides`` before the client is entered."""
        self.polls = polls
        """The Game worker's polls; there are none without a database and a Model client."""


def fast_settings(**overrides: Any) -> Settings:
    """The tests' Settings: a worker that polls an empty queue every ``FAST_POLL_SECONDS``."""
    return Settings(game_poll_interval_seconds=FAST_POLL_SECONDS, **overrides)


def app_client(
    database: Database | None = None,
    model: ModelClient | None = None,
    *,
    settings: Settings | None = None,
    **dependencies: Any,
) -> AppClient:
    """Build the app on ``database`` with ``model`` and a client for it; entering starts the app.

    ``dependencies`` are further ``AppDependencies`` fields (a Referee, a seed source, ...). The
    database is not seeded here: a test seeds what it needs.
    """
    polls = Polls()
    built = AppDependencies(
        database=database, model_client=model, worker_polled=polls, **dependencies
    )
    return AppClient(create_app(settings or fast_settings(), built), polls)


def seeded(api: TestClient, harness: str = "native-bare-v1") -> dict[str, Any]:
    """The seeded Experiment whose Agents use the named Harness version."""
    experiments: list[dict[str, Any]] = api.get("/api/experiments").json()
    [experiment] = [e for e in experiments if e["agents"][0]["harness_version"]["name"] == harness]
    return experiment


def post_game(
    api: TestClient, white: int = 0, black: int = 1, harness: str = "native-bare-v1"
) -> dict[str, Any]:
    """Queue a Game between two of the seeded Experiment's Agents; return it as created."""
    experiment = seeded(api, harness)
    agents = experiment["agents"]
    response = api.post(
        "/api/games",
        json={
            "experiment_id": experiment["id"],
            "white_agent_id": agents[white]["id"],
            "black_agent_id": agents[black]["id"],
        },
    )
    assert response.status_code == 201, response.text
    created: dict[str, Any] = response.json()
    return created


def read_game(api: TestClient, game_id: str) -> dict[str, Any]:
    game: dict[str, Any] = api.get(f"/api/games/{game_id}").json()
    return game


def wait_until_over(api: AppClient, game_id: str) -> dict[str, Any]:
    """Read the Game once the worker has finished with it, reading again after each worker poll."""
    deadline = time.monotonic() + OVER_TIMEOUT_SECONDS
    while (game := read_game(api, game_id))["status"] in ("queued", "running"):
        assert api.polls.wait_for_more(1), (
            f"Game still {game['status']}: the worker stopped polling"
        )
        assert time.monotonic() < deadline, f"Game still {game['status']} after many polls"
    return game


def start_game(
    api: AppClient, white: int = 0, black: int = 1, harness: str = "native-bare-v1"
) -> dict[str, Any]:
    """Queue a Game and return it once the worker has played it."""
    return wait_until_over(api, post_game(api, white, black, harness)["id"])


def queue_pairs(api: TestClient, pairs: int, **body: Any) -> list[dict[str, Any]]:
    """Queue Game pairs in the seeded v1 Experiment; return the Games as queued."""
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
