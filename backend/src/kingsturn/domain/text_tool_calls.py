"""The ``text`` Tool-call protocol, version 1: reading a tool call from a reply (ADR-0007).

Under ``text`` the Model is offered no native function definitions. It writes one block per reply::

    <tool_call>
    {"name": "submit_move", "arguments": {"move": "Nf3"}}
    </tool_call>

Text before the block is allowed. Generation stops at ``CLOSE_TAG`` (the stop sequence), so a
Provider that honours it returns the block without its closing tag; anything after the first block
(a Provider that ignored the stop sequence) is cut off. The parser is strict: nothing is repaired.
Its wording and rules are part of the protocol's version (docs/thesis/experiments.md).
"""

import json
from collections.abc import Sequence
from dataclasses import dataclass
from enum import StrEnum

from kingsturn.domain.model_json import MAX_ARGUMENT_NESTING, UnusableJson, read_model_json

OPEN_TAG = "<tool_call>"
CLOSE_TAG = "</tool_call>"
_MAX_BLOCK_NESTING = MAX_ARGUMENT_NESTING + 1
"""The block is one level around the arguments."""
BAD_SHAPE = (
    'the tool call block must be a JSON object with exactly two keys: "name", a string, '
    'and "arguments".'
)


@dataclass(frozen=True)
class TextToolCall:
    """A well-formed block naming an offered Tool, with its arguments as JSON object text.

    ``reply`` is the reply as the conversation keeps it: up to and including the closing tag.
    ``trailing`` is the text after the block that was cut off.
    """

    name: str
    arguments: str
    reply: str
    trailing: str


class MalformedKind(StrEnum):
    """Why a block is not a tool call the Turn can run."""

    UNPARSEABLE = "unparseable"
    UNKNOWN_TOOL = "unknown_tool"
    BAD_ARGUMENTS = "bad_arguments"


@dataclass(frozen=True)
class MalformedBlock:
    """A block that tried to call a Tool but breaks the protocol: a Malformed tool call.

    ``name`` is the offered Tool it named (bad arguments), or ``""`` otherwise: a name that is
    not offered may be any length and stays in ``reason`` and ``body`` only. ``body`` is
    the raw text between the tags, as the Model wrote it.
    """

    kind: MalformedKind
    reason: str
    name: str
    body: str
    reply: str
    trailing: str


@dataclass(frozen=True)
class NoToolCall:
    """A reply with no block: handled like a ``native`` reply without a tool call (#24)."""

    reply: str


ParsedReply = TextToolCall | MalformedBlock | NoToolCall


def parse_reply(text: str, offered: Sequence[str], *, stopped: bool) -> ParsedReply:
    """Read the tool call in ``text``, one reply of the Model.

    ``offered`` are the names of the Tools the Model may call. ``stopped`` is true when generation
    ended at the stop sequence (or naturally), false when it was cut off at the output-token limit.
    """
    start = text.find(OPEN_TAG)
    if start == -1:
        return NoToolCall(text)
    end = text.find(CLOSE_TAG, start)
    if end == -1 and not stopped:
        return NoToolCall(text)
    if end == -1:
        body = text[start + len(OPEN_TAG) :]
        reply, trailing = text + CLOSE_TAG, ""
    else:
        body = text[start + len(OPEN_TAG) : end]
        reply, trailing = text[: end + len(CLOSE_TAG)], text[end + len(CLOSE_TAG) :]

    def malformed(kind: MalformedKind, reason: str, name: str = "") -> MalformedBlock:
        return MalformedBlock(kind, reason, name, body, reply, trailing)

    try:
        block = read_model_json(
            body, max_nesting=_MAX_BLOCK_NESTING, object_pairs_hook=_without_duplicates
        )
    except _DuplicateKeyError:
        return malformed(MalformedKind.UNPARSEABLE, "the tool call block has a duplicate key.")
    except UnusableJson:
        return malformed(MalformedKind.UNPARSEABLE, "the tool call block is not valid JSON.")
    if (
        not isinstance(block, dict)
        or block.keys() != {"name", "arguments"}
        or not isinstance(block["name"], str)
    ):
        return malformed(MalformedKind.UNPARSEABLE, BAD_SHAPE)
    name = block["name"]
    if name not in offered:
        reason = f"there is no tool named {name}. Available tools: {', '.join(offered)}."
        return malformed(MalformedKind.UNKNOWN_TOOL, reason)
    if not isinstance(block["arguments"], dict):
        return malformed(MalformedKind.BAD_ARGUMENTS, "the arguments are not a JSON object.", name)
    return TextToolCall(
        name=name,
        arguments=json.dumps(block["arguments"]),
        reply=reply,
        trailing=trailing,
    )


def words_before_block(text: str) -> str:
    """The text a reply has before its tool call block: the Model's own words (#210).

    The block is the tool call itself, and text after it was cut off from the conversation, so
    neither is what the Model said. A reply without a block is all words.
    """
    start = text.find(OPEN_TAG)
    return text if start == -1 else text[:start]


class _DuplicateKeyError(Exception):
    """A JSON object in the block names a key twice; ``json`` would silently keep the last."""


def _without_duplicates(pairs: list[tuple[str, object]]) -> dict[str, object]:
    keys = [key for key, _ in pairs]
    if len(set(keys)) != len(keys):
        raise _DuplicateKeyError
    return dict(pairs)
