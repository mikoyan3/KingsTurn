"""The Tools of one Turn, written once as plain functions over the Game state (ADR-0012).

The MCP adapter serves these methods. Each one classifies its own call and returns the Tool call
outcome (CONTEXT.md): the Agent loop records it and never reads state left behind here.
"""

import chess

from kingsturn.application.tool_call_outcome import (
    AcceptedMove,
    IllegalMoveAttempt,
    ToolCallOutcome,
)
from kingsturn.domain.chess_rules import MoveRejected, read_move


class TurnTools:
    """Tool functions bound to the position of one Turn."""

    def __init__(self, board: chess.Board) -> None:
        self._board = board.copy()

    def submit_move(self, move: str) -> ToolCallOutcome:
        """Submit a move in SAN or UCI. A legal move ends the Turn."""
        try:
            chosen = read_move(self._board, move)
        except MoveRejected as rejected:
            return IllegalMoveAttempt(
                result=f"Illegal move: {rejected.reason}",
                reason=rejected.reason,
                kind=rejected.kind,
            )
        san = self._board.san(chosen.move)
        return AcceptedMove(
            result=f"Move accepted: {san}.",
            move=chosen.move,
            san=san,
            notation_mismatch=chosen.notation_mismatch,
        )
