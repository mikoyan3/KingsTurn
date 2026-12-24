"""Every preset offers exactly what the Tool set of that name offered before #220 (ADR-0036).

``fixtures/golden/tool_sets_before_220.json`` was captured from the fixed Tool sets just before
Tools could be chosen one by one: for each set, the function definitions the Model was offered
and the text each Tool answered in one position. It is never regenerated: a preset that differs
from it is another experiment under an old name.
"""

import json
from pathlib import Path

import pytest

from game_seats import START
from kingsturn.application.ports.json_value import JsonValue
from known_games import position
from tool_turns import call_tool, offered_functions

GOLDEN = json.loads(
    (Path(__file__).parent / "fixtures" / "golden" / "tool_sets_before_220.json").read_text("utf-8")
)
MOVES = ("e4", "e5", "Nf3", "Nc6", "Bb5", "d6")
"""The captured position: a pinned knight, a named opening and some history."""
ARGUMENTS: dict[str, dict[str, JsonValue]] = {
    "submit_move": {"move": "e5"},  # illegal here, so the Turn goes on
    "get_legal_moves": {"square": "f3"},
    "try_move": {"move": "Bxc6+"},
    "get_square_info": {"square": "e5"},
    "write_note": {"text": "Plan: castle kingside."},
}


def offered(tool_set: str) -> dict[str, object]:
    """What a Model is offered and told under ``tool_set``."""
    functions = offered_functions(tool_set)
    return {
        "functions": functions,
        "results": {
            name: call_tool(tool_set, name, ARGUMENTS.get(name, {}), position(START, *MOVES)).result
            for name in (function["name"] for function in functions)
        },
    }


def test_the_golden_file_covers_the_twelve_tool_sets() -> None:
    assert len(GOLDEN) == 12


@pytest.mark.parametrize("tool_set", list(GOLDEN))
def test_a_preset_offers_byte_identical_tools_to_the_old_tool_set(tool_set: str) -> None:
    assert json.dumps(offered(tool_set)) == json.dumps(GOLDEN[tool_set])
