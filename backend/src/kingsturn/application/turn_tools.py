"""The Tools of one Turn, written once as plain functions over the Game state (ADR-0012).

The MCP adapter serves these methods; the Agent loop reads the state they leave behind to know
whether a move was accepted or an Illegal move attempt was made.
"""

import chess

from kingsturn.domain.chess_rules import IllegalMoveKind, MoveRejected, read_move


class TurnTools:
    """Tool functions bound to the position of one Turn."""

    def __init__(self, board: chess.Board) -> None:
        self._board = board.copy()
        self.accepted_move: chess.Move | None = None
        self.notation_mismatch: bool | None = None  # set with ``accepted_move``
        self.last_rejection: str | None = None
        self.last_rejection_kind: IllegalMoveKind | None = None

    def submit_move(self, move: str) -> str:
        """Submit a move in SAN or UCI. A legal move ends the Turn."""
        self.last_rejection = None
        self.last_rejection_kind = None
        try:
            chosen = read_move(self._board, move)
        except MoveRejected as rejected:
            self.last_rejection = rejected.reason
            self.last_rejection_kind = rejected.kind
            return f"Illegal move: {rejected.reason}"
        self.accepted_move = chosen.move
        self.notation_mismatch = chosen.notation_mismatch
        return f"Move accepted: {self._board.san(chosen.move)}."
