"""The app as the API tests use it: one builder, and the requests the tests share (#162).

``app_client`` is the one place the API tests build the app. It wires a ``Polls`` counter into the
Game worker (``AppDependencies.worker_polled``, #148), so every wait here is on the worker's real
polls or on state the API serves, never on the clock (#160, #162):

- ``wait_until_over`` and ``wait_until_evaluated`` read the API again after each worker poll. The
  worker announces a poll only once its claim attempt has returned, Game played (and evaluated) or
  not, so the read after the poll that played the Game sees it over.
- A test that must show the worker did *not* claim a Game waits for ``POLLS_THAT_CLAIM_NOTHING``
  more polls (``api.polls.wait_for_more``) and then looks.
"""

import time
from collections.abc import Mapping
from datetime import datetime
from decimal import Decimal
from typing import Any, Protocol, TypedDict, Unpack
from uuid import UUID

from fastapi import FastAPI
from fastapi.testclient import TestClient

from clocks import now
from game_seats import START, postgres_seats, queue_one
from kingsturn.adapters.http.harness_versions import HarnessDraftRequest
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlGameRepository
from kingsturn.adapters.persistence.seed import EXPERIMENT_ID
from kingsturn.application.game_queue import SeedSource
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.application.ports.referee import Referee
from kingsturn.application.ports.tools import ToolServer
from kingsturn.composition import AppDependencies
from kingsturn.config import Settings
from kingsturn.domain.lineup import LineupModel
from kingsturn.domain.pricing import PriceTable
from kingsturn.domain.referee import RefereeSettings
from kingsturn.main import create_app
from worker_polls import POLL_TIMEOUT_SECONDS, Polls

FAST_POLL_SECONDS = 0.01
"""How long the tests' worker waits between polls of an empty queue."""
POLLS_THAT_CLAIM_NOTHING = 3
"""How many worker polls a test waits for before it checks that none of them claimed a Game."""
OVER_TIMEOUT_SECONDS = POLL_TIMEOUT_SECONDS
"""A bound only: a Game the fake Model plays is over in milliseconds."""
EVALUATION_TIMEOUT_SECONDS = POLL_TIMEOUT_SECONDS
"""A bound only, like ``OVER_TIMEOUT_SECONDS``, for the Evaluation of a played Game."""

UNKNOWN_ID = "00000000-0000-4000-8000-000000000999"
"""An id that nothing stored has."""

HARNESS_DRAFT_FIELDS = tuple(field for field in HarnessDraftRequest.model_fields if field != "name")
"""The fields of a served Harness version that a new version's request repeats, beside its name."""


class SettingsOverrides(TypedDict, total=False):
    """The Settings a test may replace."""

    game_worker_enabled: bool
    global_spending_cap_usd: Decimal


class OtherDependencies(TypedDict, total=False):
    """The ``AppDependencies`` a test may replace beside the database and the Model client."""

    referee: Referee
    referee_settings: RefereeSettings
    seed_source: SeedSource
    spending_caps: bool
    tool_server: ToolServer
    lineup: tuple[LineupModel, ...]
    price_table: PriceTable


class ApiResponse(Protocol):
    """What the tests read of the test client's response."""

    @property
    def status_code(self) -> int: ...
    @property
    def headers(self) -> Mapping[str, str]: ...
    @property
    def text(self) -> str: ...
    def json(self) -> Any: ...


class AppClient(TestClient):
    """A test client of the KingsTurn app that knows its app and counts its worker's polls."""

    def __init__(self, app: FastAPI, polls: Polls) -> None:
        super().__init__(app)
        self.fastapi = app
        """The app itself, e.g. for ``dependency_overrides`` before the client is entered."""
        self.polls = polls
        """The Game worker's polls; there are none without a database and a Model client."""


def fast_settings(**overrides: Unpack[SettingsOverrides]) -> Settings:
    """The tests' Settings: a worker that polls an empty queue every ``FAST_POLL_SECONDS``."""
    return Settings(game_poll_interval_seconds=FAST_POLL_SECONDS, **overrides)


def app_client(
    database: Database | None = None,
    model: ModelClient | None = None,
    *,
    settings: Settings | None = None,
    **dependencies: Unpack[OtherDependencies],
) -> AppClient:
    """Build the app on ``database`` with ``model`` and a client for it; entering starts the app.

    The database is not seeded here: a test seeds what it needs.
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


def game_between(
    white: object, black: object, experiment: object = EXPERIMENT_ID
) -> dict[str, str]:
    """The body of a ``POST /api/games``: the ids of two Agents and of their Experiment."""
    return {
        "experiment_id": str(experiment),
        "white_agent_id": str(white),
        "black_agent_id": str(black),
    }


def post_game(
    api: TestClient, white: int = 0, black: int = 1, harness: str = "native-bare-v1"
) -> dict[str, Any]:
    """Queue a Game between two of the seeded Experiment's Agents; return it as created."""
    experiment = seeded(api, harness)
    agents = experiment["agents"]
    response = api.post(
        "/api/games",
        json=game_between(agents[white]["id"], agents[black]["id"], experiment["id"]),
    )
    assert response.status_code == 201, response.text
    created: dict[str, Any] = response.json()
    return created


def queue_game_in_database(database: Database) -> UUID:
    """Seed the database and queue one Game of the v1 Experiment straight into it, so that the Game
    is there before an app starts, and stays queued under an app without a Model client."""
    seats = postgres_seats(database)
    return queue_one(
        SqlGameRepository(database),
        experiment_id=seats.experiment_id,
        white=seats.white,
        black=seats.black,
        start_fen=START,
        queued_at=now(),
    )


def moment(served: str) -> datetime:
    """A served time, to compare as a time: as text, "26.5Z" sorts before "26Z"."""
    return datetime.fromisoformat(served)


def read_game(api: TestClient, game_id: str) -> dict[str, Any]:
    response = api.get(f"/api/games/{game_id}")
    assert response.status_code == 200, response.text
    game: dict[str, Any] = response.json()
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


def evaluation_sets(api: TestClient, game_id: str) -> list[dict[str, Any]]:
    """The Game's stored Evaluation sets as served."""
    response = api.get(f"/api/games/{game_id}/evaluations")
    assert response.status_code == 200, response.text
    sets: list[dict[str, Any]] = response.json()
    return sets


def wait_until_evaluated(api: AppClient, game_id: str) -> None:
    """Wait until the worker has stored the Game's Evaluation set."""
    deadline = time.monotonic() + EVALUATION_TIMEOUT_SECONDS
    while not evaluation_sets(api, game_id):
        assert api.polls.wait_for_more(1), "the worker stopped polling"
        assert time.monotonic() < deadline, "the Game was never evaluated"


def start_game(
    api: AppClient, white: int = 0, black: int = 1, harness: str = "native-bare-v1"
) -> dict[str, Any]:
    """Queue a Game and return it once the worker has played it."""
    return wait_until_over(api, post_game(api, white, black, harness)["id"])


def stop_after_current(api: TestClient) -> None:
    """Stop the queue: the worker claims no further Game, so what is queued stays queued."""
    response = api.post("/api/queue/stop-after-current")
    assert response.status_code == 200, response.text


def post_game_pairs(
    api: TestClient,
    experiment_id: str,
    body: Mapping[str, object],
    *,
    headers: Mapping[str, str] | None = None,
) -> ApiResponse:
    """Ask for Game pairs in an Experiment; the answer may be a refusal."""
    return api.post(f"/api/experiments/{experiment_id}/game-pairs", json=body, headers=headers)


def queue_pairs(api: TestClient, pairs: int, **body: object) -> list[dict[str, Any]]:
    """Queue Game pairs in the seeded v1 Experiment; return the Games as queued."""
    response = post_game_pairs(api, seeded(api)["id"], {"pairs": pairs, **body})
    assert response.status_code == 201, response.text
    games: list[dict[str, Any]] = response.json()["games"]
    return games


def queue_status(api: TestClient) -> dict[str, Any]:
    response = api.get("/api/queue")
    assert response.status_code == 200, response.text
    status: dict[str, Any] = response.json()
    return status


def versions(api: TestClient) -> list[dict[str, Any]]:
    """The stored Harness versions as served, oldest first."""
    response = api.get("/api/harness-versions")
    assert response.status_code == 200, response.text
    body: list[dict[str, Any]] = response.json()
    return body


def draft_from(version: dict[str, Any], **changes: object) -> dict[str, Any]:
    """What "New version from this" sends: the version's fields, changed, plus a change note."""
    draft = {field: version[field] for field in ("name", *HARNESS_DRAFT_FIELDS)}
    return {**draft, "based_on_id": version["id"], "change_note": "A test draft.", **changes}


def preview(api: TestClient, draft: dict[str, Any]) -> dict[str, Any]:
    """The prompts a Model would receive under ``draft``."""
    response = api.post("/api/harness-versions/preview", json=draft)
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def refused_fields(response: ApiResponse) -> list[list[str | int]]:
    """The fields a ``validation_failed`` refusal names."""
    assert response.status_code == 422, response.text[:200]
    body = response.json()
    assert body["code"] == "validation_failed"
    return [error["loc"] for error in body["errors"]]
