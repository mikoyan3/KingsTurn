"""Asking the Model for an Explanation (#222, research design §24 and §29, ADR-0037).

A Harness version can ask for one or two sentences with every Move. It is a setting of the
version: off for every existing one, and when on, one fixed, versioned sentence is added on its own
line after the system prompt. Every Model gets the same sentence.
"""

import io
import json
import zipfile
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app_client import (
    AppClient,
    app_client,
    draft_from,
    game_between,
    preview,
    versions,
    wait_until_over,
)
from fakes import FakeModelClient, Reply
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from known_games import FOOLS_MATE
from played_experiment import GPT, LLAMA

SENTENCE_V1 = "With each move, write one or two sentences explaining why you chose it."
"""Explanation sentence version 1, as the owner froze it after the trial (#211)."""


@pytest.fixture
def api(database: Database) -> Iterator[TestClient]:
    seed_slice_one(database)
    with app_client(database) as client:
        yield client


def test_existing_versions_do_not_ask_for_an_explanation(api: TestClient) -> None:
    v1, v2 = versions(api)

    assert (v1["explanation_sentence_version"], v2["explanation_sentence_version"]) == (None, None)


def test_a_new_version_can_ask_for_an_explanation(api: TestClient) -> None:
    v2 = versions(api)[1]

    response = api.post(
        "/api/harness-versions",
        json=draft_from(
            v2,
            name="text-bare-explained-v1",
            tool_call_protocol="text",
            explanation_sentence_version=1,
        ),
    )

    assert response.status_code == 201, response.text
    assert response.json()["explanation_sentence_version"] == 1
    assert versions(api)[2]["explanation_sentence_version"] == 1


def test_a_draft_without_the_setting_does_not_ask_for_an_explanation(api: TestClient) -> None:
    draft = draft_from(versions(api)[0], name="native-bare-v3")
    del draft["explanation_sentence_version"]

    response = api.post("/api/harness-versions", json=draft)

    assert response.status_code == 201, response.text
    assert response.json()["explanation_sentence_version"] is None


def test_preview_under_native_shows_the_sentence_on_its_own_line_after_the_system_prompt(
    api: TestClient,
) -> None:
    v2 = versions(api)[1]

    shown = preview(api, draft_from(v2, explanation_sentence_version=1))

    assert shown["system_prompt"] == f"{v2['system_prompt']}\n{SENTENCE_V1}"


def test_preview_under_text_shows_the_sentence_before_the_protocol_and_the_tools(
    api: TestClient,
) -> None:
    v2 = versions(api)[1]

    shown = preview(api, draft_from(v2, tool_call_protocol="text", explanation_sentence_version=1))

    assert shown["system_prompt"].startswith(
        f"{v2['system_prompt']}\n{SENTENCE_V1}\n\nYou call tools by writing a tool call block"
    )
    assert shown["system_prompt"].count(SENTENCE_V1) == 1


@pytest.mark.parametrize("protocol", ["native", "text"])
def test_without_the_setting_the_preview_has_no_sentence(api: TestClient, protocol: str) -> None:
    v2 = versions(api)[1]

    shown = preview(api, draft_from(v2, tool_call_protocol=protocol))

    assert SENTENCE_V1 not in shown["system_prompt"]


def block(move: str) -> str:
    """A ``text`` tool call block submitting ``move``, as a Provider that honours the stop
    sequence returns it."""
    return f'<tool_call>\n{{"name": "submit_move", "arguments": {{"move": "{move}"}}}}\n'


def explained_version(api: TestClient) -> dict[str, Any]:
    """A ``text`` version made from native-bare-v2 that asks for an Explanation."""
    response = api.post(
        "/api/harness-versions",
        json=draft_from(
            versions(api)[1],
            name="text-bare-explained-v1",
            tool_call_protocol="text",
            explanation_sentence_version=1,
            change_note="Ask for an Explanation with every Move (#222).",
        ),
    )
    assert response.status_code == 201, response.text
    created: dict[str, Any] = response.json()
    return created


def play_fools_mate(api: AppClient, version: dict[str, Any]) -> dict[str, Any]:
    """An Experiment of GPT (White) and Llama (Black) under ``version``; its first Game, played."""
    experiment = api.post(
        "/api/experiments",
        json={
            "name": "Explanation",
            "opening_suite": "v1",
            "spending_cap_usd": "5",
            "agents": [
                {"model": model, "harness_version_id": version["id"]} for model in (GPT, LLAMA)
            ],
        },
    )
    assert experiment.status_code == 201, experiment.text
    agents = {agent["model"]: agent["id"] for agent in experiment.json()["agents"]}
    queued = api.post(
        "/api/games",
        json=game_between(agents[GPT], agents[LLAMA], experiment.json()["id"]),
    )
    assert queued.status_code == 201, queued.text
    return wait_until_over(api, queued.json()["id"])


def system_prompt_sent(call: dict[str, Any]) -> str:
    [system] = [m for m in json.loads(call["raw_request"])["messages"] if m["role"] == "system"]
    content: str = system["content"]
    return content


def test_every_model_gets_the_same_sentence(database: Database) -> None:
    seed_slice_one(database)
    model = FakeModelClient(
        Reply(content=f"This move is the plan.\n{block(move)}") for move in FOOLS_MATE
    )
    with app_client(database, model) as api:
        version = explained_version(api)
        game = play_fools_mate(api, version)

    prompts = {
        (turn["color"], system_prompt_sent(call))
        for turn in game["turns"]
        for call in turn["model_calls"]
    }
    sent = {prompt for _, prompt in prompts}
    assert {color for color, _ in prompts} == {"white", "black"}
    [prompt] = sent
    assert prompt.startswith(f"{version['system_prompt']}\n{SENTENCE_V1}\n\nYou call tools")


def test_a_move_without_an_explanation_is_no_error_and_costs_no_strike(
    database: Database,
) -> None:
    seed_slice_one(database)
    model = FakeModelClient(Reply(content=block(move)) for move in FOOLS_MATE)
    with app_client(database, model) as api:
        game = play_fools_mate(api, explained_version(api))

    assert (game["result"], game["termination"]) == ("0-1", "checkmate")
    assert [
        (
            t["outcome"],
            t["move_san"],
            t["model_call_count"],
            t["illegal_move_attempts"],
            t["malformed_tool_calls"],
            t["model_calls"][0]["reply_text"],
        )
        for t in game["turns"]
    ] == [("move", move, 1, 0, 0, None) for move in FOOLS_MATE]


def test_a_game_under_a_version_that_asks_says_so(database: Database) -> None:
    # The viewer labels a reply's text "Explanation" only for an Agent whose version asks for it.
    seed_slice_one(database)
    model = FakeModelClient(Reply(content=block(move)) for move in FOOLS_MATE)
    with app_client(database, model) as api:
        game = play_fools_mate(api, explained_version(api))

    assert game["white_agent"]["explanation_sentence_version"] == 1
    assert game["black_agent"]["explanation_sentence_version"] == 1


def test_a_game_under_a_version_that_does_not_ask_says_so(database: Database) -> None:
    seed_slice_one(database)
    model = FakeModelClient(Reply(content=block(move)) for move in FOOLS_MATE)
    with app_client(database, model) as api:
        text_v2 = api.post(
            "/api/harness-versions",
            json=draft_from(versions(api)[1], name="text-bare-v1", tool_call_protocol="text"),
        ).json()
        game = play_fools_mate(api, text_v2)

    assert game["white_agent"]["explanation_sentence_version"] is None
    assert game["black_agent"]["explanation_sentence_version"] is None


def test_the_comparison_shows_the_setting_and_not_a_changed_system_prompt(
    api: TestClient,
) -> None:
    v2, explained = versions(api)[1], explained_version(api)

    diff = api.get(f"/api/harness-versions/{v2['id']}/diff/{explained['id']}").json()

    settings = {row["field"]: row for row in diff["settings"]}
    assert settings["explanation_sentence_version"] == {
        "field": "explanation_sentence_version",
        "left": None,
        "right": 1,
        "changed": True,
    }
    texts = {text["field"]: text["changed"] for text in diff["texts"]}
    assert texts["system_prompt"] is False


def test_the_harness_export_holds_the_setting_in_a_new_format(api: TestClient) -> None:
    explained = explained_version(api)

    exported = api.get(f"/api/harness-versions/{explained['id']}/export").json()

    assert exported["format"] == "kingsturn.harness-version/3"
    assert exported["explanation_sentence_version"] == 1


def test_the_export_bundle_holds_the_setting_in_a_new_format(database: Database) -> None:
    seed_slice_one(database)
    model = FakeModelClient(Reply(content=block(move)) for move in FOOLS_MATE)
    with app_client(database, model) as api:
        explained = explained_version(api)
        game = play_fools_mate(api, explained)
        response = api.get(f"/api/experiments/{game['experiment_id']}/export")

    assert response.status_code == 200, response.text
    with zipfile.ZipFile(io.BytesIO(response.content)) as bundle:
        experiment = json.loads(bundle.read("experiment.json"))
    assert experiment["format"] == "kingsturn.experiment/3"
    [version] = experiment["harness_versions"]
    assert version == explained
