"""Harness versions through the HTTP API (#28, product design §7, ADR-0006).

A Harness version is never changed: "New version from this" sends a copy with its changes and a
required "what changed and why" note, and the API stores it as a new version linked to the one it
came from. Preview renders the exact system prompt and Turn message a Model would receive for a
sample position. The side-by-side diff of two texts is tested in the domain
(``test_harness_diff.py``); here only that the API serves it.
"""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app_client import app_client
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import (
    HARNESS_VERSION_ID,
    V2_HARNESS_VERSION_ID,
    seed_slice_one,
)


@pytest.fixture
def api(database: Database) -> Iterator[TestClient]:
    seed_slice_one(database)
    with app_client(database) as client:
        yield client


def versions(api: TestClient) -> list[dict[str, Any]]:
    response = api.get("/api/harness-versions")
    assert response.status_code == 200
    body: list[dict[str, Any]] = response.json()
    return body


def test_the_list_shows_every_version_oldest_first_with_its_change_note(api: TestClient) -> None:
    listed = versions(api)

    assert [(v["id"], v["name"], v["based_on_id"]) for v in listed] == [
        (str(HARNESS_VERSION_ID), "native-bare-v1", None),
        (str(V2_HARNESS_VERSION_ID), "native-bare-v2", str(HARNESS_VERSION_ID)),
    ]
    assert listed[0]["change_note"] == "The first Harness version (Slice 1)."
    assert listed[1]["change_note"] == (
        "Raised the Illegal move attempt limit from 3 to 5, and the system prompt with it, "
        "for the baseline."
    )
    assert listed[1]["turn_budget"]["max_illegal_move_attempts"] == 5


def draft_from(version: dict[str, Any], **changes: Any) -> dict[str, Any]:
    """What "New version from this" sends: the version's fields, changed, plus a change note."""
    fields = [
        "name",
        "system_prompt",
        "turn_message_template",
        "no_tool_call_reminder",
        "tools",
        "tool_call_protocol",
        "temperature",
        "reasoning_effort",
        "turn_budget",
    ]
    draft = {field: version[field] for field in fields}
    draft["based_on_id"] = version["id"]
    draft["change_note"] = "Lowered the temperature to see whether play gets steadier."
    return {**draft, **changes}


def test_a_new_version_made_from_an_existing_one_leaves_the_original_unchanged(
    api: TestClient,
) -> None:
    v2 = versions(api)[1]

    response = api.post(
        "/api/harness-versions", json=draft_from(v2, name="native-bare-v3", temperature=0.2)
    )

    assert response.status_code == 201
    created = response.json()
    assert (created["name"], created["temperature"], created["based_on_id"]) == (
        "native-bare-v3",
        0.2,
        v2["id"],
    )
    assert created["change_note"] == "Lowered the temperature to see whether play gets steadier."
    assert created["system_prompt"] == v2["system_prompt"]
    listed = versions(api)
    assert [v["name"] for v in listed] == ["native-bare-v1", "native-bare-v2", "native-bare-v3"]
    assert listed[1] == v2


def starting_values(api: TestClient) -> dict[str, Any]:
    response = api.get("/api/harness-versions/starting-values")
    assert response.status_code == 200
    body: dict[str, Any] = response.json()
    return body


def test_a_new_setup_starts_from_neutral_values_served_by_the_api(api: TestClient) -> None:
    start = starting_values(api)

    assert start["tools"] == ["submit_move"]
    assert start["tool_call_protocol"] == "text"
    assert start["explanation_sentence_version"] is None
    assert start["temperature"] is None
    assert start["reasoning_effort"] is None
    assert start["turn_budget"] == {
        "max_model_calls": 15,
        "max_output_tokens": 8000,
        "max_illegal_move_attempts": 3,
        "max_malformed_tool_calls": 3,
        "max_note_chars": 500,
    }
    for placeholder in ["{fen}", "{side_to_move}", "{move_number}", "{opponent_last_move}"]:
        assert placeholder in start["turn_message_template"]
    assert start["system_prompt"]
    assert start["name"] not in [v["name"] for v in versions(api)]


def test_the_starting_values_pass_the_preview(api: TestClient) -> None:
    shown = preview(api, starting_values(api))

    assert shown["function_names"] == []
    assert "submit_move" in shown["system_prompt"]
    assert "It is move 2." in shown["turn_message"]


def test_a_setup_from_zero_is_stored_as_the_root_of_its_lineage_with_its_note(
    api: TestClient,
) -> None:
    draft = {**starting_values(api), "name": "text-bare-v1", "change_note": "A plain baseline."}

    response = api.post("/api/harness-versions", json=draft)

    assert response.status_code == 201
    created = response.json()
    assert (created["based_on_id"], created["change_note"]) == (None, "A plain baseline.")
    assert versions(api)[-1] == created


def test_a_setup_from_zero_needs_a_note_too(api: TestClient) -> None:
    draft = {**starting_values(api), "name": "text-bare-v1", "change_note": "  "}

    response = api.post("/api/harness-versions", json=draft)

    assert refused_field(response) == ["body", "change_note"]
    assert len(versions(api)) == 2


@pytest.mark.parametrize("method", ["put", "patch", "delete"])
def test_a_stored_version_cannot_be_changed_or_deleted(api: TestClient, method: str) -> None:
    v1 = versions(api)[0]

    response = api.request(
        method.upper(), f"/api/harness-versions/{v1['id']}", json=draft_from(v1, temperature=0)
    )

    assert response.status_code == 405
    assert versions(api)[0] == v1


@pytest.mark.parametrize("note", ["", "   \n"])
def test_a_new_version_needs_a_change_note(api: TestClient, note: str) -> None:
    v1 = versions(api)[0]

    response = api.post(
        "/api/harness-versions", json=draft_from(v1, name="native-bare-v3", change_note=note)
    )

    assert refused_field(response) == ["body", "change_note"]
    assert len(versions(api)) == 2


def refused_field(response: Any) -> list[str | int]:
    """The one field a ``validation_failed`` refusal names."""
    assert response.status_code == 422, response.text[:200]
    body = response.json()
    assert body["code"] == "validation_failed"
    [error] = body["errors"]
    loc: list[str | int] = error["loc"]
    return loc


def test_a_system_prompt_over_16000_characters_is_refused(api: TestClient) -> None:
    v1 = versions(api)[0]

    response = api.post(
        "/api/harness-versions",
        json=draft_from(v1, name="native-bare-v3", system_prompt="x" * 16_001),
    )

    assert refused_field(response) == ["body", "system_prompt"]
    assert len(versions(api)) == 2


def test_a_turn_message_template_over_4000_characters_is_refused(api: TestClient) -> None:
    v1 = versions(api)[0]
    template = v1["turn_message_template"] + "x" * (4_001 - len(v1["turn_message_template"]))

    response = api.post(
        "/api/harness-versions",
        json=draft_from(v1, name="native-bare-v3", turn_message_template=template),
    )

    assert refused_field(response) == ["body", "turn_message_template"]
    assert len(versions(api)) == 2


def test_a_no_tool_call_reminder_over_1000_characters_is_refused(api: TestClient) -> None:
    v1 = versions(api)[0]

    response = api.post(
        "/api/harness-versions",
        json=draft_from(v1, name="native-bare-v3", no_tool_call_reminder="x" * 1_001),
    )

    assert refused_field(response) == ["body", "no_tool_call_reminder"]
    assert len(versions(api)) == 2


def test_a_change_note_over_2000_characters_is_refused(api: TestClient) -> None:
    v1 = versions(api)[0]

    response = api.post(
        "/api/harness-versions",
        json=draft_from(v1, name="native-bare-v3", change_note="x" * 2_001),
    )

    assert refused_field(response) == ["body", "change_note"]
    assert len(versions(api)) == 2


def test_a_new_version_needs_a_name_no_other_version_has(api: TestClient) -> None:
    v1 = versions(api)[0]

    response = api.post("/api/harness-versions", json=draft_from(v1, name="native-bare-v2"))

    assert response.status_code == 409
    assert response.json()["detail"] == "A Harness version named 'native-bare-v2' already exists"


SAMPLE_FEN = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2"
"""The preview's sample position: after 1. e4 e5 2. Nf3, Black to move."""


def preview(api: TestClient, draft: dict[str, Any]) -> dict[str, Any]:
    response = api.post("/api/harness-versions/preview", json=draft)
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def test_preview_under_native_shows_the_exact_prompts_for_a_sample_position(
    api: TestClient,
) -> None:
    v1 = versions(api)[0]

    shown = preview(api, draft_from(v1))

    assert shown["system_prompt"] == v1["system_prompt"]
    assert shown["turn_message"] == (
        f"Position (FEN): {SAMPLE_FEN}\n"
        "You play Black. It is move 2.\n"
        "Your opponent's last move: Nf3.\n"
        "Submit your move with the submit_move tool."
    )
    assert shown["function_names"] == ["submit_move"]


def test_preview_under_text_shows_the_tools_described_after_the_system_prompt(
    api: TestClient,
) -> None:
    v1 = versions(api)[0]

    shown = preview(
        api, draft_from(v1, tool_call_protocol="text", tools=["submit_move", "get_board"])
    )

    prompt = shown["system_prompt"]
    assert prompt.startswith(
        v1["system_prompt"] + "\n\nYou call tools by writing a tool call block"
    )
    assert "\n\nAvailable tools:\n\nsubmit_move: " in prompt
    assert "\n\nget_board: " in prompt
    assert shown["function_names"] == []


def test_preview_with_a_memory_tool_set_shows_a_sample_note(api: TestClient) -> None:
    v1 = versions(api)[0]

    shown = preview(api, draft_from(v1, tools=["submit_move", "write_note"]))

    assert shown["turn_message"].endswith(
        "\n\nYour note from your previous turn:\nPlan: develop the kingside and castle."
    )


@pytest.mark.parametrize(
    ("changes", "reason"),
    [
        (
            {"tools": ["get_board", "try_move"]},
            "A Harness version must offer submit_move: without it an Agent cannot play.",
        ),
        (
            {"tools": []},
            "A Harness version must offer submit_move: without it an Agent cannot play.",
        ),
        (
            {"tools": ["submit_move", "best_move"]},
            (
                "Unknown Tool: best_move. The Tools are submit_move, get_board, get_legal_moves, "
                "get_move_history, get_game_state, try_move, get_square_info, write_note, "
                "lookup_opening."
            ),
        ),
        (
            {"tools": ["submit_move", "try_move", "try_move"]},
            "The Tool try_move is listed more than once.",
        ),
        (
            {"turn_message_template": "Position: {position}"},
            "The Turn message template has an unknown placeholder: {position}",
        ),
        (
            {"turn_message_template": "Position: {fen.nothing}"},
            "The Turn message template cannot be rendered: 'str' object has no attribute 'nothing'",
        ),
        (
            {"turn_message_template": "Position: {fen"},
            "The Turn message template cannot be rendered: expected '}' before end of string",
        ),
        (
            {"turn_message_template": "Position: {fen[x]}"},
            (
                "The Turn message template cannot be rendered: "
                "string indices must be integers, not 'str'"
            ),
        ),
    ],
)
def test_a_draft_that_cannot_be_played_is_refused_by_preview_and_save(
    api: TestClient, changes: dict[str, Any], reason: str
) -> None:
    draft = draft_from(versions(api)[0], name="native-bare-v3", **changes)

    previewed = api.post("/api/harness-versions/preview", json=draft)
    saved = api.post("/api/harness-versions", json=draft)

    assert (previewed.status_code, previewed.json()["detail"]) == (422, reason)
    assert (saved.status_code, saved.json()["detail"]) == (422, reason)
    assert len(versions(api)) == 2


def test_the_diff_of_two_versions_shows_changed_texts_side_by_side_and_a_settings_table(
    api: TestClient,
) -> None:
    v1, v2 = versions(api)

    response = api.get(f"/api/harness-versions/{v1['id']}/diff/{v2['id']}")

    assert response.status_code == 200
    diff = response.json()
    assert (diff["left"]["name"], diff["right"]["name"]) == ("native-bare-v1", "native-bare-v2")
    texts = {text["field"]: text for text in diff["texts"]}
    assert list(texts) == ["system_prompt", "turn_message_template", "no_tool_call_reminder"]
    assert [t["changed"] for t in texts.values()] == [True, False, False]
    changed = [row for row in texts["system_prompt"]["rows"] if row["kind"] != "same"]
    assert changed == [
        {
            "kind": "changed",
            "left": "If a move is illegal you are told why and may try again. Three illegal "
            "moves in one turn lose the game.",
            "right": "If a move is illegal you are told why and may try again. Five illegal "
            "moves in one turn lose the game.",
        }
    ]
    settings = {row["field"]: row for row in diff["settings"]}
    assert settings["max_illegal_move_attempts"] == {
        "field": "max_illegal_move_attempts",
        "left": 3,
        "right": 5,
        "changed": True,
    }
    assert settings["temperature"]["changed"] is False
    assert [row["field"] for row in diff["settings"] if row["changed"]] == [
        "name",
        "max_illegal_move_attempts",
    ]


def save_with(api: TestClient, name: str, tools: list[str]) -> dict[str, Any]:
    """A new version made from native-bare-v1 that offers ``tools``."""
    response = api.post(
        "/api/harness-versions", json=draft_from(versions(api)[0], name=name, tools=tools)
    )
    assert response.status_code == 201, response.text
    saved: dict[str, Any] = response.json()
    return saved


def test_the_seeded_versions_offer_the_tools_of_their_tool_set(api: TestClient) -> None:
    assert [(v["tool_set"], v["tools"]) for v in versions(api)] == [
        ("bare", ["submit_move"]),
        ("bare", ["submit_move"]),
    ]


def test_tools_chosen_one_by_one_are_stored_in_the_fixed_order_as_a_custom_set(
    api: TestClient,
) -> None:
    saved = save_with(api, "one-tool-v1", ["write_note", "try_move", "submit_move"])

    assert saved["tools"] == ["submit_move", "try_move", "write_note"]
    assert saved["tool_set"] == "custom"
    assert versions(api)[2] == saved


def test_a_choice_equal_to_a_preset_keeps_the_presets_name(api: TestClient) -> None:
    saved = save_with(api, "notes-v1", ["write_note", "submit_move"])

    assert saved["tools"] == ["submit_move", "write_note"]
    assert saved["tool_set"] == "bare+memory"


def test_preview_sends_exactly_the_chosen_tools(api: TestClient) -> None:
    shown = preview(api, draft_from(versions(api)[0], tools=["get_square_info", "submit_move"]))

    assert shown["function_names"] == ["submit_move", "get_square_info"]


def test_the_diff_shows_which_tools_differ(api: TestClient) -> None:
    left = save_with(api, "left", ["submit_move", "get_board", "try_move"])
    right = save_with(api, "right", ["submit_move", "try_move", "lookup_opening"])

    diff = api.get(f"/api/harness-versions/{left['id']}/diff/{right['id']}").json()

    assert diff["tools"] == [
        {"name": "submit_move", "left": True, "right": True, "changed": False},
        {"name": "get_board", "left": True, "right": False, "changed": True},
        {"name": "try_move", "left": True, "right": True, "changed": False},
        {"name": "lookup_opening", "left": False, "right": True, "changed": True},
    ]


def test_a_version_exports_as_a_json_file(api: TestClient) -> None:
    v2 = versions(api)[1]

    response = api.get(f"/api/harness-versions/{v2['id']}/export")

    assert response.status_code == 200
    assert response.headers["content-disposition"] == (
        'attachment; filename="harness-version-native-bare-v2.json"'
    )
    exported = response.json()
    assert exported["format"] == "kingsturn.harness-version/3"
    assert {k: v for k, v in exported.items() if k != "format"} == v2


def test_diff_and_export_of_an_unknown_version_are_not_found(api: TestClient) -> None:
    v1 = versions(api)[0]
    unknown = "00000000-0000-4000-8000-00000000dead"

    assert api.get(f"/api/harness-versions/{unknown}/export").status_code == 404
    assert api.get(f"/api/harness-versions/{v1['id']}/diff/{unknown}").status_code == 404


def test_a_new_version_needs_a_name_that_is_not_only_spaces(api: TestClient) -> None:
    response = api.post("/api/harness-versions", json=draft_from(versions(api)[0], name="   "))

    assert response.status_code == 422
    assert len(versions(api)) == 2


def test_the_export_schema_names_its_format_field(api: TestClient) -> None:
    schema = api.get("/openapi.json").json()
    export = schema["paths"]["/api/harness-versions/{version_id}/export"]["get"]
    reference = export["responses"]["200"]["content"]["application/json"]["schema"]["$ref"]

    exported = schema["components"]["schemas"][reference.rsplit("/", 1)[-1]]
    assert "format" in exported["properties"]
