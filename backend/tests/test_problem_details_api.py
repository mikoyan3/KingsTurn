"""Every API error is RFC 9457 Problem Details with a stable ``code`` (#151, ADR-0029).

One test per error the API answers today: the status, the ``application/problem+json`` content type
and the ``code`` a client branches on. Which request causes each error is tested where the feature
is (``test_games_api.py``, ``test_game_queue_api.py``, ...); these tests pin the shape.
"""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app_client import (
    UNKNOWN_ID,
    ApiResponse,
    app_client,
    draft_from,
    game_between,
    stop_after_current,
    versions,
)
from fakes import FakeModelClient, FakeReferee
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import (
    AGENT_IDS,
    EXPERIMENT_ID,
    V2_EXPERIMENT_ID,
    seed_slice_one,
)

WHITE, BLACK = AGENT_IDS.values()


@pytest.fixture
def api(database: Database) -> Iterator[TestClient]:
    seed_slice_one(database)
    with app_client(database, FakeModelClient()) as client:
        stop_after_current(client)
        yield client


def problem(response: ApiResponse, status: int, code: str) -> dict[str, Any]:
    """The Problem Details body, once its status, content type and code are as expected."""
    assert response.status_code == status, response.text
    assert response.headers["content-type"] == "application/problem+json"
    body: dict[str, Any] = response.json()
    assert body["code"] == code
    assert body["status"] == status
    assert body["type"] == f"urn:kingsturn:problem:{code}"
    assert isinstance(body["title"], str)
    assert isinstance(body["detail"], str)
    return body


def test_an_unknown_game_is_no_such_game(api: TestClient) -> None:
    problem(api.get(f"/api/games/{UNKNOWN_ID}"), 404, "no_such_game")


def test_an_unknown_harness_version_is_no_such_harness_version(api: TestClient) -> None:
    problem(api.get(f"/api/harness-versions/{UNKNOWN_ID}"), 404, "no_such_harness_version")


def test_a_taken_name_is_harness_version_name_taken(api: TestClient) -> None:
    body = problem(
        api.post("/api/harness-versions", json=draft_from(versions(api)[0], name="native-bare-v2")),
        409,
        "harness_version_name_taken",
    )

    assert body["detail"] == "A Harness version named 'native-bare-v2' already exists"


def test_a_draft_that_cannot_be_played_is_invalid_harness_version(api: TestClient) -> None:
    unplayable = draft_from(
        versions(api)[0], name="native-bare-v3", turn_message_template="Position: {fen"
    )

    problem(api.post("/api/harness-versions", json=unplayable), 422, "invalid_harness_version")


def test_naming_an_agent_twice_is_cannot_schedule(api: TestClient) -> None:
    body = {"pairs": 1, "agent_ids": [str(WHITE), str(WHITE)]}

    problem(
        api.post(f"/api/experiments/{EXPERIMENT_ID}/game-pairs", json=body), 422, "cannot_schedule"
    )


def test_queueing_pairs_with_an_outside_agent_is_agent_not_in_experiment(api: TestClient) -> None:
    body = {"pairs": 1, "agent_ids": [str(WHITE), UNKNOWN_ID]}

    problem(
        api.post(f"/api/experiments/{EXPERIMENT_ID}/game-pairs/estimate", json=body),
        422,
        "agent_not_in_experiment",
    )


def test_evaluating_a_game_that_is_not_finished_is_game_not_finished(database: Database) -> None:
    seed_slice_one(database)
    with app_client(database, FakeModelClient(), referee=FakeReferee({})) as api:
        stop_after_current(api)
        game = api.post("/api/games", json=game_between(WHITE, BLACK)).json()

        response = api.post(f"/api/games/{game['id']}/evaluations")

    problem(response, 409, "game_not_finished")


def test_the_evaluations_of_an_unknown_game_are_no_such_game(api: TestClient) -> None:
    problem(api.get(f"/api/games/{UNKNOWN_ID}/evaluations"), 404, "no_such_game")


def test_an_app_without_a_database_answers_no_database() -> None:
    problem(app_client().get("/api/experiments"), 503, "no_database")


def test_starting_a_game_without_a_model_client_is_no_model_client(database: Database) -> None:
    seed_slice_one(database)
    api = app_client(database)

    problem(api.post("/api/games", json=game_between(WHITE, BLACK)), 503, "no_model_client")


def test_evaluating_without_a_referee_is_no_referee(api: TestClient) -> None:
    problem(api.post(f"/api/games/{UNKNOWN_ID}/evaluations"), 503, "no_referee")


def test_an_unknown_experiment_is_no_such_experiment(api: TestClient) -> None:
    unknown = game_between(WHITE, BLACK, experiment=UNKNOWN_ID)

    problem(api.post("/api/games", json=unknown), 404, "no_such_experiment")


def test_an_unknown_agent_is_no_such_agent(api: TestClient) -> None:
    problem(api.post("/api/games", json=game_between(WHITE, UNKNOWN_ID)), 404, "no_such_agent")


def test_an_agent_of_another_experiment_is_agent_not_in_experiment(api: TestClient) -> None:
    [other] = [e for e in api.get("/api/experiments").json() if e["id"] == str(V2_EXPERIMENT_ID)]
    outsider = other["agents"][0]["id"]

    problem(
        api.post("/api/games", json=game_between(WHITE, outsider)),
        422,
        "agent_not_in_experiment",
    )


def test_a_field_the_request_got_wrong_is_validation_failed(api: TestClient) -> None:
    body = problem(
        api.post(f"/api/experiments/{EXPERIMENT_ID}/game-pairs", json={"pairs": 0}),
        422,
        "validation_failed",
    )

    assert body["detail"] == "1 field is not valid."
    assert body["errors"] == [
        {
            "loc": ["body", "pairs"],
            "msg": "Input should be greater than or equal to 1",
            "type": "greater_than_equal",
        }
    ]


def test_an_unknown_url_is_not_found(api: TestClient) -> None:
    problem(api.get("/api/nothing-here"), 404, "not_found")


def test_the_openapi_document_shows_the_error_model() -> None:
    document = app_client().get("/openapi.json").json()
    responses = document["paths"]["/api/games/{game_id}"]["get"]["responses"]

    assert responses["404"]["content"] == {
        "application/problem+json": {"schema": {"$ref": "#/components/schemas/Problem"}}
    }
    assert responses["422"]["content"] == {
        "application/problem+json": {"schema": {"$ref": "#/components/schemas/ValidationProblem"}}
    }
    schemas = document["components"]["schemas"]
    assert "no_such_game" in schemas["Problem"]["properties"]["code"]["enum"]
    assert "HTTPValidationError" not in schemas
