"""Which tool calls never reach a Tool, tested at the ``run_tool_call`` seam (#101).

A scripted session stands for the Tools of the Turn, so each test sees whether anything ran. One
test uses the real MCP server: KingsTurn must be able to explain every call it refuses (#390).
"""

import asyncio
import json
from typing import cast

import chess
import pytest

from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.ports.json_value import JsonObject, JsonValue
from kingsturn.application.ports.model_client import FunctionDefinition
from kingsturn.application.ports.tools import ServerRefusal, ToolSession
from kingsturn.application.tool_call_outcome import (
    MalformedToolCall,
    ToolCallOutcome,
    ValidToolCall,
)
from kingsturn.application.turn_tools import BoardTurnTools, run_tool_call
from kingsturn.domain.tools import TOOL_ORDER

MOVE_PARAMETERS: JsonObject = {
    "type": "object",
    "properties": {"move": {"type": "string"}},
    "required": ["move"],
}


class ScriptedSession:
    """A ToolSession offering submit_move; every call it receives gets the same scripted reply."""

    def __init__(self, reply: ToolCallOutcome | ServerRefusal) -> None:
        self._reply = reply
        self.calls: list[str] = []

    @property
    def functions(self) -> tuple[FunctionDefinition, ...]:
        return (FunctionDefinition("submit_move", "", MOVE_PARAMETERS),)

    async def call(self, name: str, arguments: JsonObject) -> ToolCallOutcome | ServerRefusal:
        self.calls.append(name)
        return self._reply


def classify(session: ToolSession, name: str, raw_arguments: str) -> ToolCallOutcome:
    return asyncio.run(run_tool_call(session, name, raw_arguments))


def test_a_call_to_an_unknown_tool_is_malformed_names_the_tools_offered_and_runs_nothing() -> None:
    session = ScriptedSession(ValidToolCall("never"))

    outcome = classify(session, "get_board", "{}")

    assert outcome == MalformedToolCall(
        result="Malformed tool call: there is no tool named get_board. "
        "Available tools: submit_move."
    )
    assert session.calls == []


@pytest.mark.parametrize("raw_arguments", ["e4 please", "[1, 2]", '"e4"'])
def test_arguments_that_are_not_a_json_object_are_malformed_and_nothing_runs(
    raw_arguments: str,
) -> None:
    session = ScriptedSession(ValidToolCall("never"))

    outcome = classify(session, "submit_move", raw_arguments)

    assert outcome == MalformedToolCall(
        result="Malformed tool call: the arguments are not a JSON object."
    )
    assert session.calls == []


@pytest.mark.parametrize(
    ("raw_arguments", "reason"),
    [
        ("{}", '"move" is missing. You sent {}.'),
        ('{"to":"é4"}', '"move" is missing. You sent {"to": "é4"}.'),
        ('{"move": 5}', '"move" must be a string. You sent {"move": 5}.'),
        ('{"move": null}', '"move" must be a string. You sent {"move": null}.'),
    ],
)
def test_a_call_the_server_refuses_is_malformed_and_told_in_kingsturns_own_words(
    raw_arguments: str, reason: str
) -> None:
    session = ScriptedSession(ServerRefusal(content="the library's words"))

    outcome = classify(session, "submit_move", raw_arguments)

    assert outcome == MalformedToolCall(
        result=f"Malformed tool call: the arguments do not fit submit_move: {reason}"
    )


def test_a_refused_call_shows_only_the_start_of_long_arguments() -> None:
    session = ScriptedSession(ServerRefusal(content="the library's words"))

    outcome = classify(session, "submit_move", f'{{"note": "{"a" * 1000}"}}')

    # 200 characters of what was sent: the 10 of `{"note": "`, then 190 letters.
    assert outcome.result.endswith(f' You sent {{"note": "{"a" * 190}….')


def test_a_refusal_of_arguments_that_fit_is_a_fault_of_kingsturn_not_of_the_model() -> None:
    session = ScriptedSession(ServerRefusal(content="Error executing tool submit_move"))

    with pytest.raises(RuntimeError, match="Error executing tool submit_move"):
        classify(session, "submit_move", '{"move": "e4"}')


@pytest.mark.parametrize("value", [None, True, 5, 1.5, [], ["e4"], {}, {"move": "e4"}])
def test_every_value_the_mcp_server_refuses_is_explained_for_every_argument(
    value: JsonValue,
) -> None:
    async def outcomes() -> list[tuple[str, str, ToolCallOutcome]]:
        async with McpToolServer().open(BoardTurnTools(chess.Board()), TOOL_ORDER) as session:
            return [
                (
                    tool.name,
                    argument,
                    await run_tool_call(session, tool.name, json.dumps({argument: value})),
                )
                for tool in session.functions
                for argument in cast(JsonObject, tool.parameters["properties"])
            ]

    called = asyncio.run(outcomes())

    assert {name for name, _, _ in called} == {
        "submit_move",
        "get_legal_moves",
        "try_move",
        "get_square_info",
        "write_note",
    }
    for name, argument, outcome in called:
        assert isinstance(outcome, MalformedToolCall)
        assert outcome.result.startswith(
            f'Malformed tool call: the arguments do not fit {name}: "{argument}" must be a string.'
        )


def test_the_outcome_of_a_tool_that_ran_passes_through_unchanged() -> None:
    outcome = ValidToolCall("Probed: hi")

    assert classify(ScriptedSession(outcome), "submit_move", '{"move": "e4"}') == outcome
