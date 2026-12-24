"""Requests holding a value the database cannot store are refused with the field's name (#348).

PostgreSQL text rejects NUL (ADR-0017) and an integer column has an end. Such a request answered
500; it is the client's to correct, so it is a ``validation_failed``.
"""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app_client import HARNESS_DRAFT_FIELDS, app_client
from kingsturn.adapters.http.harness_versions import MAX_TURN_BUDGET_LIMIT
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import HARNESS_VERSION_ID, seed_slice_one


@pytest.fixture
def api(database: Database) -> Iterator[TestClient]:
    seed_slice_one(database)
    with app_client(database) as client:
        yield client


def draft(api: TestClient, **changes: object) -> dict[str, Any]:
    """A new version's request, made from the first seeded one."""
    seeded = api.get(f"/api/harness-versions/{HARNESS_VERSION_ID}").json()
    fields = {field: seeded[field] for field in HARNESS_DRAFT_FIELDS}
    return {**fields, "name": "v3", "based_on_id": seeded["id"], "change_note": "Why.", **changes}


def experiment(**changes: object) -> dict[str, Any]:
    agent = {"model": "gpt-4.1-mini", "harness_version_id": str(HARNESS_VERSION_ID)}
    return {"name": "New", "agents": [agent], **changes}


def refused_field(api: TestClient, path: str, body: dict[str, Any]) -> list[str | int]:
    """The one field that ``POST path`` refuses ``body`` for."""
    response = api.post(path, json=body)
    assert (response.status_code, response.json()["code"]) == (422, "validation_failed")
    [error] = response.json()["errors"]
    field: list[str | int] = error["loc"]
    return field


@pytest.mark.parametrize(
    "field", ["system_prompt", "turn_message_template", "no_tool_call_reminder", "change_note"]
)
def test_a_nul_in_a_text_of_a_harness_version_is_refused(api: TestClient, field: str) -> None:
    body = draft(api, **{field: "before\x00after"})

    assert refused_field(api, "/api/harness-versions", body) == ["body", field]


def test_a_text_of_a_harness_version_may_hold_tabs_and_line_breaks(api: TestClient) -> None:
    response = api.post("/api/harness-versions", json=draft(api, system_prompt="One.\n\tTwo."))

    assert response.status_code == 201, response.text
    assert response.json()["system_prompt"] == "One.\n\tTwo."


def test_a_nul_in_an_experiments_name_is_refused(api: TestClient) -> None:
    body = experiment(name="before\x00after")

    assert refused_field(api, "/api/experiments", body) == ["body", "name"]


LIMITS = [
    "max_model_calls",
    "max_output_tokens",
    "max_illegal_move_attempts",
    "max_malformed_tool_calls",
    "max_note_chars",
]


@pytest.mark.parametrize("limit", LIMITS)
def test_a_turn_budget_limit_that_is_too_high_is_refused(api: TestClient, limit: str) -> None:
    body = draft(api)
    body["turn_budget"][limit] = 3_000_000_000

    assert refused_field(api, "/api/harness-versions", body) == ["body", "turn_budget", limit]


def test_the_highest_turn_budget_is_stored(api: TestClient) -> None:
    highest = dict.fromkeys(LIMITS, MAX_TURN_BUDGET_LIMIT)

    response = api.post("/api/harness-versions", json=draft(api, turn_budget=highest))

    assert response.status_code == 201, response.text
    assert response.json()["turn_budget"] == highest


@pytest.mark.parametrize(
    ("changes", "field"),
    [
        pytest.param({"opening_suite": "v" * 201}, ["opening_suite"], id="opening-suite"),
        pytest.param(
            {"agents": [{"model": "m" * 201, "harness_version_id": str(HARNESS_VERSION_ID)}]},
            ["agents", 0, "model"],
            id="model",
        ),
    ],
)
def test_an_endless_name_in_a_new_experiment_is_refused(
    api: TestClient, changes: dict[str, object], field: list[str | int]
) -> None:
    assert refused_field(api, "/api/experiments", experiment(**changes)) == ["body", *field]


@pytest.mark.parametrize("path", ["/api/harness-versions", "/api/harness-versions/preview"])
def test_a_template_that_pads_a_placeholder_without_end_is_refused(
    api: TestClient, path: str
) -> None:
    # A width that could still be rendered here, but not a thousand times as wide.
    body = draft(api, turn_message_template="Move {move_number:>2000000}")

    response = api.post(path, json=body)

    assert (response.status_code, response.json()["code"]) == (422, "invalid_harness_version")
    assert response.json()["detail"] == (
        "The Turn message template pads or cuts a placeholder to more than 999 characters."
    )


def test_a_template_may_pad_a_placeholder(api: TestClient) -> None:
    body = draft(api, turn_message_template="Move {move_number:>5}")

    response = api.post("/api/harness-versions/preview", json=body)

    assert response.status_code == 200, response.text
    assert response.json()["turn_message"] == "Move     2"
