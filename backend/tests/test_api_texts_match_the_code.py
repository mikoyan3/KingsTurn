"""Texts and lists the API and the Tools state by hand, against the code they repeat (#327).

An OpenAPI description taken from a docstring, a Tool description a Model reads and a closed list
typed into a request model cannot be built from the constant they repeat without changing what is
served, so they are compared here instead.
"""

from typing import Any

from kingsturn.adapters.mcp.server import WRITE_NOTE_DESCRIPTION
from kingsturn.composition import AppDependencies
from kingsturn.config import Settings
from kingsturn.domain.harness import (
    EXPLANATION_SENTENCES,
    ToolCallProtocol,
    TurnBudget,
)
from kingsturn.domain.ratings import ANCHOR
from kingsturn.domain.spending import ESTIMATE_ASSUMPTIONS_V1
from kingsturn.main import create_app


def schema(name: str) -> dict[str, Any]:
    document = create_app(Settings(), AppDependencies()).openapi()
    found: dict[str, Any] = document["components"]["schemas"][name]
    return found


def allowed(field: dict[str, Any]) -> set[object]:
    """The values a property of the OpenAPI document allows, ``null`` left out."""
    values: set[object] = set()
    for option in field.get("anyOf", [field]):
        values.update(option.get("enum", []))
        if "const" in option:
            values.add(option["const"])
    return values


def test_a_harness_draft_allows_the_protocols_and_sentences_the_domain_has() -> None:
    for name in ("HarnessDraftRequest", "HarnessDraftResponse"):
        properties = schema(name)["properties"]

        assert allowed(properties["tool_call_protocol"]) == set(ToolCallProtocol)
        assert allowed(properties["explanation_sentence_version"]) == set(EXPLANATION_SENTENCES)


def test_the_spend_estimate_states_the_assumptions_it_is_made_with() -> None:
    description = " ".join(schema("SpendEstimateResponse")["description"].split())
    assumed = ESTIMATE_ASSUMPTIONS_V1

    assert f"x {assumed.measured_margin} where they have played" in description
    assert (
        f"{assumed.model_calls_per_turn} model calls of {assumed.input_tokens_per_call:,} input "
        "tokens"
    ) in description
    assert f"{assumed.turns_per_side} Turns a side" in description


def test_the_rating_states_the_mean_it_is_anchored_at() -> None:
    assert f"Experiment mean {ANCHOR:.0f}" in schema("RatingResponse")["description"]


def test_write_note_tells_a_model_the_default_note_length() -> None:
    length = TurnBudget().max_note_chars

    assert f"at most {length} characters" in WRITE_NOTE_DESCRIPTION
    assert f"first {length} characters" in WRITE_NOTE_DESCRIPTION
