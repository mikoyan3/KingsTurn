"""Tool calls whose arguments Python's ``json`` cannot turn into a usable value (#350).

They are the Model's mistake, so they are Malformed tool calls (ADR-0007): counted, answered and
followed by another try, where the Game was aborted as KingsTurn's own ``internal_error``.
"""

import asyncio
from dataclasses import replace
from uuid import uuid4

import chess
import pytest

from fakes import FakeModelClient, Reply, submit_move
from game_seats import in_memory_seats
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.adapters.providers.reply_texts import NO_TEXT, reply_texts
from kingsturn.application.agent_loop import play_turn
from kingsturn.application.ports.model_client import ToolCall
from kingsturn.domain.harness import Agent, ToolCallProtocol
from kingsturn.domain.tools import SUBMIT_MOVE, WRITE_NOTE
from kingsturn.domain.turns import ToolCallValidity, TurnOutcome, TurnRecord

UNUSABLE = [
    # Python refuses to read an integer of more than 4,300 digits.
    pytest.param('{"move": ' + "9" * 5_000 + "}", id="endless-integer"),
    pytest.param('{"move": ' + "[" * 100_000 + "]" * 100_000 + "}", id="endless-nesting"),
    # Half of an emoji: Python reads it, but no text with it can be sent or stored.
    pytest.param('{"move": "e4 \\ud83d"}', id="half-a-character"),
    pytest.param('{"move": "e4", "\\ud83d": 1}', id="half-a-character-in-a-key"),
]


def play(protocol: ToolCallProtocol, *replies: Reply) -> TurnRecord:
    """The first Turn of a Game under ``protocol``, with Notes on offer."""
    seat = in_memory_seats().white
    harness = replace(
        seat.harness, id=uuid4(), tool_call_protocol=protocol, tools=(SUBMIT_MOVE, WRITE_NOTE)
    )
    agent = Agent(id=seat.id, name=seat.name, model=seat.model, harness=harness)
    return asyncio.run(
        play_turn(agent, chess.Board(), "your move", FakeModelClient(replies), McpToolServer())
    )


def assert_answered_as_malformed_and_played_on(turn: TurnRecord, result: str) -> None:
    refused, accepted = turn.tool_calls
    assert (refused.validity, refused.result) == (ToolCallValidity.MALFORMED, result)
    assert accepted.validity == ToolCallValidity.VALID
    assert (turn.outcome, turn.malformed_tool_calls) == (TurnOutcome.MOVE, 1)
    assert turn.infrastructure_events == []


@pytest.mark.parametrize("arguments", UNUSABLE)
def test_under_native_unusable_arguments_are_a_malformed_tool_call(arguments: str) -> None:
    turn = play(
        ToolCallProtocol.NATIVE,
        Reply(tool_calls=(ToolCall(id="call_1", name=SUBMIT_MOVE, arguments=arguments),)),
        submit_move("e4"),
    )

    assert_answered_as_malformed_and_played_on(
        turn, "Malformed tool call: the arguments are not a JSON object."
    )
    assert turn.tool_calls[0].arguments == arguments


@pytest.mark.parametrize("arguments", UNUSABLE)
def test_under_text_an_unusable_block_is_a_malformed_tool_call(arguments: str) -> None:
    turn = play(
        ToolCallProtocol.TEXT,
        Reply(content=f'<tool_call>\n{{"name": "submit_move", "arguments": {arguments}}}\n'),
        Reply(content='<tool_call>\n{"name": "submit_move", "arguments": {"move": "e4"}}\n'),
    )

    assert_answered_as_malformed_and_played_on(
        turn, "Malformed tool call: the tool call block is not valid JSON."
    )


def test_a_whole_emoji_written_as_two_escapes_is_text_like_any_other() -> None:
    note = ToolCall(id="call_1", name=WRITE_NOTE, arguments='{"text": "\\ud83d\\ude00"}')

    turn = play(ToolCallProtocol.NATIVE, Reply(tool_calls=(note,)), submit_move("e4"))

    assert turn.note_written == "\N{GRINNING FACE}"


@pytest.mark.parametrize("depth", [1, 100, 900, 5_000])
def test_nested_arguments_of_any_depth_never_abort_the_turn(depth: int) -> None:
    arguments = '{"move": ' + "[" * depth + "]" * depth + "}"

    turn = play(
        ToolCallProtocol.NATIVE,
        Reply(tool_calls=(ToolCall(id="call_1", name=SUBMIT_MOVE, arguments=arguments),)),
        submit_move("e4"),
    )

    assert (turn.outcome, turn.malformed_tool_calls) == (TurnOutcome.MOVE, 1)


@pytest.mark.parametrize(
    ("protocol", "lists", "refusal"),
    [
        (ToolCallProtocol.NATIVE, 98, "Input should be a valid string"),
        (ToolCallProtocol.TEXT, 98, "Input should be a valid string"),
        (ToolCallProtocol.NATIVE, 99, "the arguments are not a JSON object."),
        (ToolCallProtocol.TEXT, 99, "the tool call block is not valid JSON."),
    ],
)
def test_the_server_refuses_nested_arguments_itself_as_deep_as_it_can_read_them(
    protocol: ToolCallProtocol, lists: int, refusal: str
) -> None:
    arguments = '{"move": ' + "[" * lists + "]" * lists + "}"
    replies = {
        ToolCallProtocol.NATIVE: (
            Reply(tool_calls=(ToolCall(id="call_1", name=SUBMIT_MOVE, arguments=arguments),)),
            submit_move("e4"),
        ),
        ToolCallProtocol.TEXT: (
            Reply(content=f'<tool_call>{{"name": "submit_move", "arguments": {arguments}}}'),
            Reply(content='<tool_call>{"name": "submit_move", "arguments": {"move": "e4"}}'),
        ),
    }

    turn = play(protocol, *replies[protocol])

    assert refusal in turn.tool_calls[0].result
    assert (turn.outcome, turn.malformed_tool_calls) == (TurnOutcome.MOVE, 1)


@pytest.mark.parametrize("protocol", ToolCallProtocol)
def test_a_stored_reply_nested_without_end_reads_as_no_text(protocol: ToolCallProtocol) -> None:
    raw = '{"choices": ' + "[" * 100_000 + "]" * 100_000 + "}"

    assert reply_texts(raw, protocol) == NO_TEXT
