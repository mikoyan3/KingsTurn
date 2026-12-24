"""Which tool calls never reach a Tool, tested at the ``run_tool_call`` seam (#101).

A scripted session stands for the Tools of the Turn, so each test sees whether anything ran.
"""

import asyncio

import pytest

from kingsturn.application.ports.json_value import JsonObject
from kingsturn.application.ports.model_client import FunctionDefinition
from kingsturn.application.ports.tools import ServerRefusal, ToolSession
from kingsturn.application.tool_call_outcome import (
    MalformedToolCall,
    ToolCallOutcome,
    ValidToolCall,
)
from kingsturn.application.turn_tools import run_tool_call


class ScriptedSession:
    """A ToolSession offering submit_move; every call it receives gets the same scripted reply."""

    def __init__(self, reply: ToolCallOutcome | ServerRefusal) -> None:
        self._reply = reply
        self.calls: list[str] = []

    @property
    def functions(self) -> tuple[FunctionDefinition, ...]:
        return (FunctionDefinition(name="submit_move", description="", parameters={}),)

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


def test_a_call_the_server_refuses_is_malformed_and_keeps_the_servers_text() -> None:
    session = ScriptedSession(ServerRefusal(content="Missing required argument 'move'"))

    outcome = classify(session, "submit_move", "{}")

    assert outcome == MalformedToolCall(
        result="Malformed tool call: Missing required argument 'move'"
    )


def test_the_outcome_of_a_tool_that_ran_passes_through_unchanged() -> None:
    outcome = ValidToolCall("Probed: hi")

    assert classify(ScriptedSession(outcome), "submit_move", '{"move": "e4"}') == outcome
