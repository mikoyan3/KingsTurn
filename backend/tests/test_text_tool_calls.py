"""The ``text`` Tool-call protocol's parser, version 1 (seam 2, a pure domain function; #24).

The parser reads one reply of the Model and finds its tool call: one ``<tool_call>`` block holding
a JSON object ``{"name": ..., "arguments": {...}}``. It is strict: nothing is repaired (ADR-0007).
Generation stops at ``</tool_call>``, so a Provider that honours the stop sequence returns the block
without its closing tag; ``stopped`` says the reply ended there, not at the output-token limit.
"""

import pytest

from kingsturn.domain.text_tool_calls import (
    MalformedBlock,
    MalformedKind,
    NoToolCall,
    TextToolCall,
    parse_reply,
    words_before_block,
)

OFFERED = ("submit_move", "get_board")


def test_a_valid_block_is_a_tool_call_with_its_name_and_arguments() -> None:
    reply = 'I develop a pawn.\n<tool_call>\n{"name": "submit_move", "arguments": {"move": "e4"}}\n'

    parsed = parse_reply(reply, OFFERED, stopped=True)

    assert parsed == TextToolCall(
        name="submit_move",
        arguments='{"move": "e4"}',
        reply=reply + "</tool_call>",
        trailing="",
    )


def test_a_block_that_is_not_json_is_unparseable() -> None:
    reply = '<tool_call>\n{"name": "submit_move", "arguments": {"move": "e4"}\n'

    parsed = parse_reply(reply, OFFERED, stopped=True)

    assert parsed == MalformedBlock(
        kind=MalformedKind.UNPARSEABLE,
        reason="the tool call block is not valid JSON.",
        name="",
        body='\n{"name": "submit_move", "arguments": {"move": "e4"}\n',
        reply=reply + "</tool_call>",
        trailing="",
    )


def test_a_block_naming_a_tool_that_is_not_offered_is_an_unknown_tool_with_no_name() -> None:
    # The name the Model wrote stays in the reason and the body only: it may be any length, and a
    # stored tool call names only a Tool the Turn offers (or none).
    reply = '<tool_call>{"name": "get_evaluation", "arguments": {}}'

    parsed = parse_reply(reply, OFFERED, stopped=True)

    assert parsed == MalformedBlock(
        kind=MalformedKind.UNKNOWN_TOOL,
        reason="there is no tool named get_evaluation. Available tools: submit_move, get_board.",
        name="",
        body='{"name": "get_evaluation", "arguments": {}}',
        reply=reply + "</tool_call>",
        trailing="",
    )


def test_arguments_that_are_not_a_json_object_are_bad_arguments() -> None:
    reply = '<tool_call>{"name": "submit_move", "arguments": "e4"}'

    parsed = parse_reply(reply, OFFERED, stopped=True)

    assert parsed == MalformedBlock(
        kind=MalformedKind.BAD_ARGUMENTS,
        reason="the arguments are not a JSON object.",
        name="submit_move",
        body='{"name": "submit_move", "arguments": "e4"}',
        reply=reply + "</tool_call>",
        trailing="",
    )


def test_text_after_the_block_is_cut_off_so_the_model_cannot_invent_a_result() -> None:
    block = '<tool_call>{"name": "submit_move", "arguments": {"move": "e4"}}</tool_call>'
    invented = "\n<tool_result>Move accepted: e4.</tool_result>"

    parsed = parse_reply(block + invented, OFFERED, stopped=True)

    assert parsed == TextToolCall(
        name="submit_move", arguments='{"move": "e4"}', reply=block, trailing=invented
    )


def test_of_two_blocks_only_the_first_is_the_tool_call_and_the_second_is_cut_off() -> None:
    first = '<tool_call>{"name": "get_board", "arguments": {}}</tool_call>'
    second = '\n<tool_call>{"name": "submit_move", "arguments": {"move": "e4"}}</tool_call>'

    parsed = parse_reply(first + second, OFFERED, stopped=True)

    assert parsed == TextToolCall(name="get_board", arguments="{}", reply=first, trailing=second)


def test_a_reply_without_a_block_is_no_tool_call() -> None:
    reply = "I would play e4 here."

    assert parse_reply(reply, OFFERED, stopped=True) == NoToolCall(reply=reply)


def test_a_block_cut_off_at_the_output_token_limit_is_no_tool_call() -> None:
    # As under ``native``, a reply cut off by the Turn budget's output tokens wastes a model call
    # and is not a Malformed tool call: the Model did not finish writing it.
    reply = '<tool_call>{"name": "submit_move", "arguments": {"move": "e4"}}'

    assert parse_reply(reply, OFFERED, stopped=False) == NoToolCall(reply=reply)


@pytest.mark.parametrize(
    "body",
    [
        '"submit_move e4"',
        '{"arguments": {"move": "e4"}}',
        '{"name": "submit_move"}',
        '{"name": 1, "arguments": {}}',
        '{"name": "submit_move", "arguments": {"move": "e4"}, "id": "call_1"}',
    ],
    ids=["not an object", "no name", "no arguments", "name not a string", "an extra key"],
)
def test_json_that_is_not_a_name_and_arguments_object_is_unparseable(body: str) -> None:
    reply = f"<tool_call>{body}"

    parsed = parse_reply(reply, OFFERED, stopped=True)

    assert parsed == MalformedBlock(
        kind=MalformedKind.UNPARSEABLE,
        reason='the tool call block must be a JSON object with exactly two keys: "name", a string, '
        'and "arguments".',
        name="",
        body=body,
        reply=reply + "</tool_call>",
        trailing="",
    )


def test_a_block_with_a_duplicate_key_is_unparseable() -> None:
    body = '{"name": "get_board", "name": "submit_move", "arguments": {"move": "e4"}}'

    parsed = parse_reply(f"<tool_call>{body}", OFFERED, stopped=True)

    assert parsed == MalformedBlock(
        kind=MalformedKind.UNPARSEABLE,
        reason="the tool call block has a duplicate key.",
        name="",
        body=body,
        reply=f"<tool_call>{body}</tool_call>",
        trailing="",
    )


@pytest.mark.parametrize(
    ("reply", "words"),
    [
        ('I develop.\n<tool_call>\n{"name": "get_board"}\n</tool_call>\nmore', "I develop.\n"),
        ('<tool_call>\n{"name": "get_board", "arguments": {}}\n', ""),
        ("No block at all.", "No block at all."),
    ],
)
def test_the_words_of_a_reply_are_the_text_before_its_block(reply: str, words: str) -> None:
    """What the Model said beside a tool call (#210): the block and what follows are not words."""
    assert words_before_block(reply) == words
