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

from app_client import HARNESS_DRAFT_FIELDS, app_client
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


def new_experiment(**changes: Any) -> dict[str, Any]:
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


def test_a_pair_with_an_agent_reuses_it_and_a_new_pair_creates_exactly_one(
    api: TestClient,
) -> None:
    before = all_agents(api)

    response = api.post("/api/experiments", json=new_experiment())

    assert response.status_code == 201, response.text
    created = response.json()
    assert created["name"] == "Harness v1 vs v2"
    assert created["opening_suite"] == "v1"
    assert created["spending_cap_usd"] == "5.00"
    by_model = {agent["model"]: agent for agent in created["agents"]}
    reused, made = by_model["gpt-4.1-mini"], by_model["gpt-oss-120b"]
    assert reused["id"] == str(AGENT_IDS["gpt-4.1-mini"])
    assert made["name"] == "gpt-oss-120b · native-bare-v2"
    assert made["model"] == "gpt-oss-120b"
    assert made["harness_version"]["id"] == str(V2_HARNESS_VERSION_ID)
    after = all_agents(api)
    assert set(after) - set(before) == {made["id"]}

    again = api.post("/api/experiments", json=new_experiment(name="Second"))

    assert again.status_code == 201, again.text
    assert {agent["id"] for agent in again.json()["agents"]} == {reused["id"], made["id"]}
    assert set(all_agents(api)) == set(after)


def test_the_pre_start_estimate_is_what_queueing_the_same_round_robin_would_estimate(
    api: TestClient,
) -> None:
    experiments_before = api.get("/api/experiments").json()

    response = api.post("/api/experiments/estimate", json={**new_experiment(), "pairs": 2})

    assert response.status_code == 200, response.text
    before_creating = response.json()
    assert api.get("/api/experiments").json() == experiments_before  # nothing stored
    created = api.post("/api/experiments", json=new_experiment()).json()
    after_creating = api.post(
        f"/api/experiments/{created['id']}/game-pairs/estimate", json={"pairs": 2}
    ).json()
    assert before_creating == after_creating
    assert before_creating["games"] == 4
    assert Decimal(before_creating["experiment_cap_usd"]) == Decimal(5)
    assert Decimal(before_creating["experiment_spend_usd"]) == 0


def test_a_pre_start_estimate_of_one_agent_cannot_be_scheduled(api: TestClient) -> None:
    body = new_experiment(agents=new_experiment()["agents"][:1])

    response = api.post("/api/experiments/estimate", json={**body, "pairs": 1})

    assert (response.status_code, response.json()["code"]) == (422, "cannot_schedule")


def test_a_pair_whose_agent_name_would_be_too_long_is_refused(api: TestClient) -> None:
    v1 = api.get(f"/api/harness-versions/{HARNESS_VERSION_ID}").json()
    draft = {field: v1[field] for field in HARNESS_DRAFT_FIELDS}
    long = api.post(
        "/api/harness-versions",
        json={
            **draft,
            "name": "v" * 200,
            "based_on_id": v1["id"],
            "change_note": "A name as long as allowed.",
        },
    ).json()

    response = api.post(
        "/api/experiments",
        json=new_experiment(agents=[{"model": "gpt-4.1-mini", "harness_version_id": long["id"]}]),
    )

    assert (response.status_code, response.json()["code"]) == (422, "invalid_experiment")


UNKNOWN_VERSION = "00000000-0000-4000-8000-0000000009ff"


@pytest.mark.parametrize(
    ("changes", "status", "code"),
    [
        ({"name": "Slice 1: native-bare-v1 smoke test"}, 409, "experiment_name_taken"),
        ({"opening_suite": "v9"}, 422, "invalid_experiment"),
        (
            {"agents": [{"model": "gpt-5", "harness_version_id": str(HARNESS_VERSION_ID)}]},
            422,
            "invalid_experiment",
        ),
        (
            {"agents": [{"model": "gpt-4.1-mini", "harness_version_id": UNKNOWN_VERSION}]},
            404,
            "no_such_harness_version",
        ),
        (
            {
                "agents": [{"model": "gpt-4.1-mini", "harness_version_id": str(HARNESS_VERSION_ID)}]
                * 2
            },
            422,
            "invalid_experiment",
        ),
        ({"agents": []}, 422, "validation_failed"),
        ({"spending_cap_usd": "0"}, 422, "validation_failed"),
    ],
)
def test_a_refused_experiment_stores_nothing(
    api: TestClient, changes: dict[str, Any], status: int, code: str
) -> None:
    before = api.get("/api/experiments").json()

    response = api.post("/api/experiments", json=new_experiment(**changes))

    assert (response.status_code, response.json()["code"]) == (status, code)
    assert api.get("/api/experiments").json() == before
