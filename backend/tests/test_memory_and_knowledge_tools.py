"""The Memory and Knowledge Tools, as the Model sees them through the Tool sets (#23, ADR-0009).

Like ``test_tool_sets.py``, every test plays one Turn with the fake Model through the real
in-process MCP server. Expected texts are written out by hand, never recomputed the way the Tools
compute them. How a Note crosses from one Turn to the next is tested through the HTTP API
(``test_games_with_harness_settings_api.py``).
"""

import asyncio

import chess

from fakes import FakeModelClient, Reply, submit_move, tool_call
from game_seats import START
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.agent_loop import play_turn
from kingsturn.application.ports.json_value import JsonObject, JsonValue
from kingsturn.domain.turns import ToolCallValidity, TurnRecord
from known_games import position
from tool_turns import CALCULATE_V1, call_tool, make_agent, offered_functions

WRITE_NOTE_V1: JsonObject = {
    "name": "write_note",
    "description": "Leave a note of at most 500 characters for your next turn: it is shown in "
    "your next turn message, and only there. A later note in the same turn replaces it. Longer "
    "text is cut to its first 500 characters.",
    "parameters": {
        "type": "object",
        "properties": {"text": {"description": "The note.", "type": "string"}},
        "required": ["text"],
    },
}


def test_the_memory_layer_adds_exactly_write_note_to_a_tool_set() -> None:
    assert offered_functions("bare+memory") == [CALCULATE_V1[0], WRITE_NOTE_V1]


def play_one_turn(tool_set: str, *calls: tuple[str, dict[str, JsonValue]]) -> TurnRecord:
    """Play a Turn from the start position: the Model makes ``calls`` in order, then plays e4."""
    model = FakeModelClient(
        [
            *(
                Reply(tool_calls=(tool_call(name, arguments, f"call_{n}"),))
                for n, (name, arguments) in enumerate(calls)
            ),
            submit_move("e4", "call_move"),
        ]
    )
    return asyncio.run(
        play_turn(make_agent(tool_set), chess.Board(), "Your move.", model, McpToolServer())
    )


def test_a_note_is_kept_on_the_turn_that_wrote_it() -> None:
    turn = play_one_turn("bare+memory", ("write_note", {"text": "Plan: castle kingside."}))

    assert turn.tool_calls[0].validity == ToolCallValidity.VALID
    assert turn.tool_calls[0].result == (
        "Note saved (22 characters). It will be shown in your next turn message."
    )
    assert turn.note_written == "Plan: castle kingside."
    assert turn.note_truncated is False


def test_an_over_long_note_is_cut_to_500_characters_and_flagged() -> None:
    text = "a" * 499 + "bc" + "d" * 233  # 734 characters; the 500th is "b"

    turn = play_one_turn("bare+memory", ("write_note", {"text": text}))

    assert turn.tool_calls[0].result == (
        "Note saved, but cut to its first 500 of 734 characters. "
        "It will be shown in your next turn message."
    )
    assert turn.note_written == "a" * 499 + "b"
    assert turn.note_truncated is True


def test_a_later_note_in_the_same_turn_replaces_the_earlier_one() -> None:
    turn = play_one_turn(
        "bare+memory",
        ("write_note", {"text": "a" * 600}),
        ("write_note", {"text": "Second thoughts."}),
    )

    assert turn.note_written == "Second thoughts."
    assert turn.note_truncated is False


def test_a_turn_without_write_note_leaves_no_note() -> None:
    turn = play_one_turn("bare+memory")

    assert turn.note_written is None
    assert turn.note_truncated is None


# --- Knowledge: lookup_opening -----------------------------------------------------------------

LOOKUP_OPENING_V1: JsonObject = {
    "name": "lookup_opening",
    "description": "Look up the current position in a fixed, published opening book: the name of "
    "the opening and the book moves from here, or that the position is not in the book.",
    "parameters": {"type": "object", "properties": {}, "required": []},
}

# Expected book texts are read by hand off the Lichess chess-openings lines (c.tsv) that pass
# through each position, e.g. "C67 Ruy Lopez: Berlin Defense, l'Hermet Variation  1. e4 e5 2. Nf3
# Nc6 3. Bb5 Nf6 4. O-O Nxe4 5. d4 Nd6", continued by 6. Ba4, 6. Bxc6 and 6. dxe5 in other lines.
BERLIN = ("e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "O-O", "Nxe4")


def lookup(*sans: str) -> str:
    return call_tool("bare+book", "lookup_opening", {}, position(START, *sans)).result


def test_the_book_layer_adds_exactly_lookup_opening_to_a_tool_set() -> None:
    assert offered_functions("bare+book") == [CALCULATE_V1[0], LOOKUP_OPENING_V1]


def test_both_layers_can_be_added_to_any_tool_set_memory_first() -> None:
    assert offered_functions("calculate+memory+book") == [
        *CALCULATE_V1,
        WRITE_NOTE_V1,
        LOOKUP_OPENING_V1,
    ]


def test_lookup_opening_names_a_book_position_and_lists_its_book_moves() -> None:
    assert lookup(*BERLIN, "d4", "Nd6") == (
        "In the opening book: C67 Ruy Lopez: Berlin Defense, l'Hermet Variation.\n"
        "Book moves (3): Ba4, Bxc6, dxe5"
    )


def test_a_position_inside_a_book_line_is_named_after_the_last_named_position_of_the_game() -> None:
    assert lookup(*BERLIN, "d4", "Nd6", "Bxc6", "dxc6", "dxe5") == (
        "In the opening book: C67 Ruy Lopez: Berlin Defense, l'Hermet Variation.\n"
        "Book moves (2): Ne4, Nf5"
    )


def test_the_starting_position_is_in_the_book_without_a_name() -> None:
    assert lookup() == (
        "In the opening book; no opening is named for this position yet.\n"
        "Book moves (20): Na3, Nc3, Nf3, Nh3, a3, a4, b3, b4, c3, c4, d3, d4, e3, e4, f3, f4, "
        "g3, g4, h3, h4"
    )


def test_the_last_position_of_a_book_line_has_no_book_moves() -> None:
    assert lookup(
        *BERLIN, "d4", "Nd6", "Bxc6", "dxc6", "dxe5", "Nf5", "Qxd8+", "Kxd8", "Nc3", "Bd7"
    ) == (
        "In the opening book: C67 Ruy Lopez: Berlin Defense, Berlin Wall.\n"
        "Book moves: none, the book ends here."
    )


def test_a_position_outside_the_book_is_not_in_book() -> None:
    call = call_tool("bare+book", "lookup_opening", {}, position(START, *BERLIN, "Re1"))

    assert call.validity == ToolCallValidity.VALID
    assert call.result == "Not in the opening book."
