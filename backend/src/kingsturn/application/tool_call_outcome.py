"""The Tool call outcome: how the Turn's Tools classify one tool call (CONTEXT.md; spec #90).

Each Tool classifies its own call and returns one of these; a call that never reaches a Tool (an
unknown name, arguments that are not a JSON object, a server refusal) is classified as a
``MalformedToolCall`` by ``run_tool_call`` (turn_tools.py). Each variant carries the text the Model
is told, so the result the Agent sees and the result stored on the tool call are the same text by
construction. The Agent loop records the outcome and applies the Turn budget rules; it never reads
the Tools' state.
"""

from dataclasses import dataclass

import chess

from kingsturn.domain.chess_rules import IllegalMoveKind


@dataclass(frozen=True)
class ValidToolCall:
    """A Tool ran and changed nothing about the Turn (e.g. a Tool that is not a move)."""

    result: str


@dataclass(frozen=True)
class IllegalMoveAttempt:
    """A ``submit_move`` that is not a legal move here: counted against the Turn budget."""

    result: str
    reason: str
    kind: IllegalMoveKind


@dataclass(frozen=True)
class AcceptedMove:
    """A legal move that ends the Turn, with its Notation mismatch flag (ADR-0020)."""

    result: str
    move: chess.Move
    san: str
    notation_mismatch: bool


@dataclass(frozen=True)
class MalformedToolCall:
    """A call that is not a Tool call the Turn can run: an unknown Tool, arguments that are not a
    JSON object, or a call the server refused. Counted against the Turn budget (ADR-0010)."""

    result: str
    reason: str


@dataclass(frozen=True)
class NoteWritten:
    """A ``write_note``: the Note the Agent leaves for its next Turn, after any truncation."""

    result: str
    note: str
    truncated: bool


ToolCallOutcome = (
    ValidToolCall | IllegalMoveAttempt | AcceptedMove | MalformedToolCall | NoteWritten
)
