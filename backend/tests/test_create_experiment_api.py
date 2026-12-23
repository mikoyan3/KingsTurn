"""Creating an Experiment through the HTTP API (#30, product design §2).

The researcher picks Agents as Model x Harness version pairs. For each pair the API reuses the
Agent that already plays it, or creates exactly one, named ``<model> · <harness version name>``:
one Agent per pair keeps an Agent's Games together across Experiments.
"""

from collections.abc import Iterator
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app_client import UNKNOWN_ID, app_client, draft_from
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import (
    AGENT_IDS,
    HARNESS_VERSION_ID,
    V2_HARNESS_VERSION_ID,
    seed_slice_one,
)


@pytest.fixture
def api(database: Database) -> Iterator[TestClient]:
    seed_slice_one(database)
    with app_client(database) as client:
        yield client


def new_experiment(**changes: object) -> dict[str, Any]:
    body: dict[str, Any] = {
        "name": "Harness v1 vs v2",
        "opening_suite": "v1",
        "spending_cap_usd": "5",
        "agents": [
            {"model": "gpt-4.1-mini", "harness_version_id": str(HARNESS_VERSION_ID)},
            {"model": "gpt-oss-120b", "harness_version_id": str(V2_HARNESS_VERSION_ID)},
        ],
    }
    return {**body, **changes}


def all_agents(api: TestClient) -> dict[str, str]:
    """Every Agent of every Experiment, name by id."""
    return {
        agent["id"]: agent["name"]
        for experiment in api.get("/api/experiments").json()
        for agent in experiment["agents"]
    }


def test_a_created_experiment_is_answered_with_its_name_opening_suite_and_spending_cap(
    api: TestClient,
) -> None:
    response = api.post("/api/experiments", json=new_experiment())

    assert response.status_code == 201, response.text
    created = response.json()
    assert created["name"] == "Harness v1 vs v2"
    assert created["opening_suite"] == "v1"
    assert created["spending_cap_usd"] == "5.00"


def test_a_pair_with_an_agent_reuses_it_and_a_new_pair_creates_exactly_one(
    api: TestClient,
) -> None:
    before = all_agents(api)

    response = api.post("/api/experiments", json=new_experiment())

    assert response.status_code == 201, response.text
    created = response.json()
    by_model = {agent["model"]: agent for agent in created["agents"]}
    reused, made = by_model["gpt-4.1-mini"], by_model["gpt-oss-120b"]
    assert reused["id"] == str(AGENT_IDS["gpt-4.1-mini"])
    assert made["name"] == "gpt-oss-120b · native-bare-v2"
    assert made["model"] == "gpt-oss-120b"
    assert made["harness_version"]["id"] == str(V2_HARNESS_VERSION_ID)
    assert set(all_agents(api)) - set(before) == {made["id"]}


def test_the_same_pairs_in_a_second_experiment_create_no_agent(api: TestClient) -> None:
    first = api.post("/api/experiments", json=new_experiment()).json()
    agents = all_agents(api)

    second = api.post("/api/experiments", json=new_experiment(name="Second"))

    assert second.status_code == 201, second.text
    assert {agent["id"] for agent in second.json()["agents"]} == {
        agent["id"] for agent in first["agents"]
    }
    assert all_agents(api).keys() == agents.keys()


def test_the_pre_start_estimate_is_what_queueing_the_same_round_robin_would_estimate(
    api: TestClient,
) -> None:
    response = api.post("/api/experiments/estimate", json={**new_experiment(), "pairs": 2})

    assert response.status_code == 200, response.text
    before_creating = response.json()
    created = api.post("/api/experiments", json=new_experiment()).json()
    after_creating = api.post(
        f"/api/experiments/{created['id']}/game-pairs/estimate", json={"pairs": 2}
    ).json()
    assert before_creating == after_creating
    assert before_creating["games"] == 4
    assert Decimal(before_creating["experiment_cap_usd"]) == Decimal(5)
    assert Decimal(before_creating["experiment_spend_usd"]) == 0


def test_the_pre_start_estimate_stores_nothing(api: TestClient) -> None:
    before = api.get("/api/experiments").json()

    response = api.post("/api/experiments/estimate", json={**new_experiment(), "pairs": 2})

    assert response.status_code == 200, response.text
    assert api.get("/api/experiments").json() == before


def test_a_pre_start_estimate_of_one_agent_cannot_be_scheduled(api: TestClient) -> None:
    body = new_experiment(agents=new_experiment()["agents"][:1])

    response = api.post("/api/experiments/estimate", json={**body, "pairs": 1})

    assert (response.status_code, response.json()["code"]) == (422, "cannot_schedule")


def test_a_pair_whose_agent_name_would_be_too_long_is_refused(api: TestClient) -> None:
    v1 = api.get(f"/api/harness-versions/{HARNESS_VERSION_ID}").json()
    long = api.post("/api/harness-versions", json=draft_from(v1, name="v" * 200)).json()

    response = api.post(
        "/api/experiments",
        json=new_experiment(agents=[{"model": "gpt-4.1-mini", "harness_version_id": long["id"]}]),
    )

    assert (response.status_code, response.json()["code"]) == (422, "invalid_experiment")


@pytest.mark.parametrize(
    ("changes", "status", "code"),
    [
        pytest.param(
            {"name": "Slice 1: native-bare-v1 smoke test"},
            409,
            "experiment_name_taken",
            id="name-taken",
        ),
        pytest.param({"opening_suite": "v9"}, 422, "invalid_experiment", id="unknown-suite"),
        pytest.param(
            {"agents": [{"model": "gpt-5", "harness_version_id": str(HARNESS_VERSION_ID)}]},
            422,
            "invalid_experiment",
            id="model-outside-the-lineup",
        ),
        pytest.param(
            {"agents": [{"model": "gpt-4.1-mini", "harness_version_id": UNKNOWN_ID}]},
            404,
            "no_such_harness_version",
            id="unknown-harness-version",
        ),
        pytest.param(
            {
                "agents": [{"model": "gpt-4.1-mini", "harness_version_id": str(HARNESS_VERSION_ID)}]
                * 2
            },
            422,
            "invalid_experiment",
            id="pair-listed-twice",
        ),
        pytest.param({"agents": []}, 422, "validation_failed", id="no-agents"),
        pytest.param({"spending_cap_usd": "0"}, 422, "validation_failed", id="cap-of-zero"),
    ],
)
def test_a_refused_experiment_stores_nothing(
    api: TestClient, changes: dict[str, Any], status: int, code: str
) -> None:
    before = api.get("/api/experiments").json()

    response = api.post("/api/experiments", json=new_experiment(**changes))

    assert (response.status_code, response.json()["code"]) == (status, code)
    assert api.get("/api/experiments").json() == before
