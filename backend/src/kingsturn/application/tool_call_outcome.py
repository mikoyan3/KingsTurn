"""The Tool call outcome: how the Turn's Tools classify one tool call (CONTEXT.md; spec #90).

Each Tool classifies its own call and returns one of these. Each variant carries the text the
Model is told, so the result the Agent sees and the result stored on the tool call are the same
text by construction. The Agent loop records the outcome and applies the Turn budget rules; it
never reads the Tools' state.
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


ToolCallOutcome = ValidToolCall | IllegalMoveAttempt | AcceptedMove
