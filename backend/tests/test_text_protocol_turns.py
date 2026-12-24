"""Turns under the ``text`` Tool-call protocol, tested at the ``play_turn`` seam (#24, ADR-0007).

As in ``test_turn_rules.py``: the scripted fake Model, the real in-process MCP tool server, and
assertions only on the returned ``TurnRecord`` and on the requests the fake Model received. The
fake does not apply stop sequences, so a scripted reply with text after ``</tool_call>`` plays a
Provider that ignored the stop sequence.
"""

import logging

import pytest

from fakes import FakeModelClient, Reply, tool_call_block
from kingsturn.application.ports.model_client import (
    AssistantMessage,
    SystemMessage,
    UserMessage,
)
from kingsturn.domain.harness import ToolCallProtocol
from kingsturn.domain.turns import (
    ForfeitReason,
    ToolCallRecord,
    ToolCallValidity,
    TurnOutcome,
    TurnRecord,
)
from tool_turns import REMINDER, TURN_MESSAGE, make_agent, play


def play_text(model: FakeModelClient, tool_set: str = "bare") -> TurnRecord:
    """Play one Turn from the start position under the ``text`` protocol."""
    return play(model, agent=make_agent(tool_set, protocol=ToolCallProtocol.TEXT))


E4_BLOCK = tool_call_block("submit_move", '{"move": "e4"}')


def test_a_block_submitting_a_legal_move_ends_the_turn_with_its_move() -> None:
    model = FakeModelClient([Reply(content=E4_BLOCK)])

    turn = play_text(model)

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
    model = FakeModelClient([Reply(content=E4_BLOCK)])

    play_text(model)

    [request] = model.requests
    assert request.functions == ()
    assert request.stop == ("</tool_call>",)
    assert request.messages == (
        SystemMessage(TEXT_V1_BARE_SYSTEM_PROMPT),
        UserMessage(TURN_MESSAGE),
    )


def test_the_tool_result_is_sent_back_between_tool_result_tags_after_the_closed_block() -> None:
    first = "Opening with the e-pawn.\n" + tool_call_block("submit_move", '{"move": "e5"}')
    model = FakeModelClient([Reply(content=first), Reply(content=E4_BLOCK)])

    turn = play_text(model)

    assert turn.illegal_move_attempts == 1
    assert model.requests[1].messages[2:] == (
        AssistantMessage(content=first + "</tool_call>"),
        UserMessage(
            "<tool_result>\nIllegal move: e5 is not a legal move in this position.\n</tool_result>"
        ),
    )


BOARD_BLOCK = tool_call_block("get_board", "{}") + "</tool_call>"
INVENTED_RESULT = "\n<tool_result>\nThe board is empty.\n</tool_result>"
"""Text a Model wrote after its block, as if the Tool had answered."""


def text_after_the_block() -> FakeModelClient:
    """A Model that goes on after its ``get_board`` block, then plays e4."""
    return FakeModelClient([Reply(content=BOARD_BLOCK + INVENTED_RESULT), Reply(content=E4_BLOCK)])


def test_text_after_the_block_is_cut_off_from_the_conversation() -> None:
    model = text_after_the_block()

    play_text(model, "observe")

    assert model.requests[1].messages[2] == AssistantMessage(content=BOARD_BLOCK)


def test_text_after_the_block_is_logged(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.INFO, logger="kingsturn"):
        play_text(text_after_the_block(), "observe")

    [logged] = [r for r in caplog.records if "cut off" in r.getMessage()]
    assert logged.getMessage() == (
        f"Turn 1 (white): text after the tool call block was cut off: {INVENTED_RESULT!r}"
    )


THREE_MALFORMED_BLOCKS = (
    Reply(content='<tool_call>\n{"name": "submit_move", "arguments": {"move": "e4"\n'),
    Reply(content=tool_call_block("get_board", "{}")),
    Reply(content=tool_call_block("submit_move", '"e4"')),
)
"""Not JSON, a Tool that is not offered, and arguments that are not an object."""


def test_three_malformed_blocks_forfeit_the_turn() -> None:
    turn = play_text(FakeModelClient(THREE_MALFORMED_BLOCKS))

    assert turn.outcome == TurnOutcome.FORFEIT
    assert turn.forfeit_reason == ForfeitReason.MALFORMED_TOOL_CALL_LIMIT


def test_malformed_blocks_are_stored_raw_with_their_reasons() -> None:
    turn = play_text(FakeModelClient(THREE_MALFORMED_BLOCKS))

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
            Reply(content=E4_BLOCK, finish_reason="length"),
            E4_BLOCK,
        ),
        (
            Reply(content=E4_BLOCK, finish_reason="content_filter"),
            E4_BLOCK,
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
    model = FakeModelClient([reply, Reply(content=E4_BLOCK)])

    turn = play_text(model)

    assert turn.outcome == TurnOutcome.MOVE
    assert turn.malformed_tool_calls == 0
    assert [call.call_id for call in turn.tool_calls] == ["text_2"]
    sent_back = (AssistantMessage(content=kept),) if kept is not None else ()
    assert model.requests[1].messages[2:] == (*sent_back, UserMessage(REMINDER))
