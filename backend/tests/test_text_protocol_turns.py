"""Turns under the ``text`` Tool-call protocol, tested at the ``play_turn`` seam (#24, ADR-0007).

As in ``test_turn_rules.py``: the scripted fake Model, the real in-process MCP tool server, and
assertions only on the returned ``TurnRecord`` and on the requests the fake Model received. The
fake does not apply stop sequences, so a scripted reply with text after ``</tool_call>`` plays a
Provider that ignored the stop sequence.
"""

import asyncio
import logging
from uuid import uuid4

import chess
import pytest

from fakes import FakeModelClient, Reply
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.agent_loop import play_turn
from kingsturn.application.ports.model_client import (
    AssistantMessage,
    SystemMessage,
    UserMessage,
)
from kingsturn.domain.harness import Agent, HarnessVersion, ToolCallProtocol, TurnBudget
from kingsturn.domain.tools import TOOL_PRESETS
from kingsturn.domain.turns import (
    ForfeitReason,
    ToolCallRecord,
    ToolCallValidity,
    TurnOutcome,
    TurnRecord,
)

SYSTEM_PROMPT = "You are a chess player."
TURN_MESSAGE = "Submit your move with the submit_move tool."
REMINDER = "You did not call a tool. Submit your move by calling the submit_move tool."


def text_agent(tool_set: str = "bare", **budget: int) -> Agent:
    harness = HarnessVersion(
        id=uuid4(),
        name="text-test-harness",
        system_prompt=SYSTEM_PROMPT,
        turn_message_template="{fen}",
        no_tool_call_reminder=REMINDER,
        tool_set=tool_set,
        tools=TOOL_PRESETS[tool_set],
        tool_call_protocol=ToolCallProtocol.TEXT,
        temperature=1.0,
        reasoning_effort=None,
        turn_budget=TurnBudget(**budget),
    )
    return Agent(id=uuid4(), name="text-agent", model="gpt-4.1-mini", harness=harness)


def play(model: FakeModelClient, agent: Agent | None = None) -> TurnRecord:
    return asyncio.run(
        play_turn(agent or text_agent(), chess.Board(), TURN_MESSAGE, model, McpToolServer())
    )


def block(name: str, arguments: str) -> str:
    """A tool call block as a Provider that honours the stop sequence returns it: unclosed."""
    return f'<tool_call>\n{{"name": "{name}", "arguments": {arguments}}}\n'


def test_a_block_submitting_a_legal_move_ends_the_turn_with_its_move() -> None:
    model = FakeModelClient([Reply(content=block("submit_move", '{"move": "e4"}'))])

    turn = play(model)

    assert turn.outcome == TurnOutcome.MOVE
    assert (turn.move_uci, turn.move_san) == ("e2e4", "e4")
    assert turn.tool_calls == [
        ToolCallRecord(
            sequence=1,
            model_call_sequence=1,
            call_id="text_1",
            name="submit_move",
            arguments='{"move": "e4"}',
            result="Move accepted: e4.",
            validity=ToolCallValidity.VALID,
            notation_mismatch=False,
        )
    ]


# The Tool description of protocol `text` v1, pinned word for word: it is part of the protocol's
# version (docs/thesis/experiments.md), so a refactor cannot change what the Model is told.
TEXT_V1_BARE_SYSTEM_PROMPT = (
    "You are a chess player.\n"
    "\n"
    "You call tools by writing a tool call block: a JSON object with the tool's name and its "
    "arguments, between <tool_call> and </tool_call> tags, like this:\n"
    "<tool_call>\n"
    '{"name": "tool_name", "arguments": {"argument_name": "value"}}\n'
    "</tool_call>\n"
    "Write at most one tool call block per reply and nothing after it: your reply ends at "
    "</tool_call>. You may write text before the block. The tool's result is sent back to you "
    "between <tool_result> and </tool_result> tags.\n"
    "\n"
    "Available tools:\n"
    "\n"
    "submit_move: Submit your chess move in SAN (e.g. Nf3) or UCI (e.g. g1f3). A legal move ends "
    "your turn; an illegal one is explained and you may try again.\n"
    'Arguments (JSON schema): {"type": "object", "properties": {"move": {"description": '
    '"The move in SAN or UCI.", "type": "string"}}, "required": ["move"]}'
)


def test_a_model_call_carries_the_stop_sequence_and_tools_described_in_the_prompt_only() -> None:
    model = FakeModelClient([Reply(content=block("submit_move", '{"move": "e4"}'))])

    play(model)

    [request] = model.requests
    assert request.functions == ()
    assert request.stop == ("</tool_call>",)
    assert request.messages == (
        SystemMessage(TEXT_V1_BARE_SYSTEM_PROMPT),
        UserMessage(TURN_MESSAGE),
    )


def test_the_tool_result_is_sent_back_between_tool_result_tags_after_the_closed_block() -> None:
    first = "Opening with the e-pawn.\n" + block("submit_move", '{"move": "e5"}')
    model = FakeModelClient(
        [Reply(content=first), Reply(content=block("submit_move", '{"move": "e4"}'))]
    )

    turn = play(model)

    assert turn.illegal_move_attempts == 1
    assert model.requests[1].messages[2:] == (
        AssistantMessage(content=first + "</tool_call>"),
        UserMessage(
            "<tool_result>\nIllegal move: e5 is not a legal move in this position.\n</tool_result>"
        ),
    )


def test_text_after_the_block_is_cut_off_from_the_conversation_and_logged(
    caplog: pytest.LogCaptureFixture,
) -> None:
    closed = block("get_board", "{}") + "</tool_call>"
    invented = "\n<tool_result>\nThe board is empty.\n</tool_result>"
    model = FakeModelClient(
        [Reply(content=closed + invented), Reply(content=block("submit_move", '{"move": "e4"}'))]
    )

    with caplog.at_level(logging.INFO, logger="kingsturn"):
        play(model, text_agent("observe"))

    assert model.requests[1].messages[2] == AssistantMessage(content=closed)
    [logged] = [r for r in caplog.records if "cut off" in r.getMessage()]
    assert logged.getMessage() == (
        f"Turn 1 (white): text after the tool call block was cut off: {invented!r}"
    )


def test_malformed_blocks_are_stored_with_their_reason_and_three_forfeit_the_turn() -> None:
    model = FakeModelClient(
        [
            Reply(content='<tool_call>\n{"name": "submit_move", "arguments": {"move": "e4"\n'),
            Reply(content=block("get_board", "{}")),
            Reply(content=block("submit_move", '"e4"')),
        ]
    )

    turn = play(model)

    assert turn.outcome == TurnOutcome.FORFEIT
    assert turn.forfeit_reason == ForfeitReason.MALFORMED_TOOL_CALL_LIMIT
    assert [(c.call_id, c.name, c.arguments, c.result, c.validity) for c in turn.tool_calls] == [
        (
            "text_1",
            "",
            '\n{"name": "submit_move", "arguments": {"move": "e4"\n',
            "Malformed tool call: the tool call block is not valid JSON.",
            ToolCallValidity.MALFORMED,
        ),
        (
            "text_2",
            "",
            '\n{"name": "get_board", "arguments": {}}\n',
            "Malformed tool call: there is no tool named get_board. Available tools: submit_move.",
            ToolCallValidity.MALFORMED,
        ),
        (
            "text_3",
            "submit_move",
            '\n{"name": "submit_move", "arguments": "e4"}\n',
            "Malformed tool call: the arguments are not a JSON object.",
            ToolCallValidity.MALFORMED,
        ),
    ]


@pytest.mark.parametrize(
    ("reply", "kept"),
    [
        (Reply(content="I would play e4."), "I would play e4."),
        (
            Reply(content=block("submit_move", '{"move": "e4"}'), finish_reason="length"),
            block("submit_move", '{"move": "e4"}'),
        ),
        (
            Reply(content=block("submit_move", '{"move": "e4"}'), finish_reason="content_filter"),
            block("submit_move", '{"move": "e4"}'),
        ),
        (Reply(content=None, finish_reason="length"), None),
    ],
    ids=[
        "no block",
        "block cut off at the output-token limit",
        "block cut off by the content filter",
        "empty reply",
    ],
)
def test_a_reply_without_a_finished_block_gets_the_reminder_and_is_not_malformed(
    reply: Reply, kept: str | None
) -> None:
    # The same rule as under ``native``: a wasted model call, not a Malformed tool call (#24).
    model = FakeModelClient([reply, Reply(content=block("submit_move", '{"move": "e4"}'))])

    turn = play(model)

    assert turn.outcome == TurnOutcome.MOVE
    assert turn.malformed_tool_calls == 0
    assert [call.call_id for call in turn.tool_calls] == ["text_2"]
    sent_back = (AssistantMessage(content=kept),) if kept is not None else ()
    assert model.requests[1].messages[2:] == (*sent_back, UserMessage(REMINDER))
