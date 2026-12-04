"""Chess rules as KingsTurn applies them, on top of python-chess (ADR-0002).

- ``read_move``: what a ``submit_move`` means. SAN or UCI is accepted; anything else is an Illegal
  move attempt with a reason the Agent is told.
- ``game_outcome``: the normal chess endings. Draws by threefold repetition and the fifty-move rule
  are applied as soon as they can be claimed, because Agents have no way to claim them.
- ``forfeit_outcome``: a forfeited Turn loses the Game (ADR-0010).
- ``replay``: rebuild a position from the recorded Moves.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum

import chess
import chess.pgn


class Termination(StrEnum):
    """How a Game ended."""

    CHECKMATE = "checkmate"
    STALEMATE = "stalemate"
    INSUFFICIENT_MATERIAL = "insufficient_material"
    THREEFOLD_REPETITION = "threefold_repetition"
    FIFTY_MOVES = "fifty_moves"
    FORFEIT = "forfeit"


@dataclass(frozen=True)
class GameOutcome:
    """The result of a Game ("1-0", "0-1", "1/2-1/2"), why it ended, and the winner if any."""

    result: str
    termination: Termination
    winner: chess.Color | None


class MoveRejected(Exception):  # noqa: N818 - domain wording: an Illegal move attempt
    """An Illegal move attempt: not a legal move here. ``reason`` is what the Agent is told."""

    def __init__(self, text: str, reason: str) -> None:
        super().__init__(reason)
        self.text = text
        self.reason = reason


_READ_HELP = "cannot be read as a move in SAN (e.g. Nf3) or UCI (e.g. g1f3)."

_TERMINATIONS = {
    chess.Termination.CHECKMATE: Termination.CHECKMATE,
    chess.Termination.STALEMATE: Termination.STALEMATE,
    chess.Termination.INSUFFICIENT_MATERIAL: Termination.INSUFFICIENT_MATERIAL,
    chess.Termination.THREEFOLD_REPETITION: Termination.THREEFOLD_REPETITION,
    chess.Termination.FIVEFOLD_REPETITION: Termination.THREEFOLD_REPETITION,
    chess.Termination.FIFTY_MOVES: Termination.FIFTY_MOVES,
    chess.Termination.SEVENTYFIVE_MOVES: Termination.FIFTY_MOVES,
}


def read_move(board: chess.Board, text: str) -> chess.Move:
    """The legal move ``text`` names in ``board`` (SAN or UCI); raises ``MoveRejected`` otherwise.

    Never changes ``board``.
    """
    candidate = text.strip()
    if not candidate:
        raise MoveRejected(text, "No move was given.")
    move = _parse_uci(board, text, candidate) or _parse_san(board, text, candidate)
    if move not in board.legal_moves:  # the null move ("0000", "--") parses but is never legal
        raise MoveRejected(text, f"{candidate} is not a legal move in this position.")
    return move


def _parse_uci(board: chess.Board, text: str, candidate: str) -> chess.Move | None:
    try:
        move = chess.Move.from_uci(candidate.lower())
    except chess.InvalidMoveError:
        return None
    try:
        # parse_uci also maps king-takes-rook castling (e1h1) to the standard form.
        return board.parse_uci(move.uci())
    except chess.IllegalMoveError:
        if board.is_pseudo_legal(move):
            raise MoveRejected(
                text,
                f"{candidate} is not a legal move in this position: "
                "it would leave your king in check.",
            ) from None
        raise MoveRejected(text, f"{candidate} is not a legal move in this position.") from None


def _parse_san(board: chess.Board, text: str, candidate: str) -> chess.Move:
    try:
        return board.parse_san(candidate)
    except chess.AmbiguousMoveError:
        raise MoveRejected(
            text,
            f"{candidate} is ambiguous: more than one piece can make it. "
            "Add the origin file or rank (e.g. Nhg3).",
        ) from None
    except chess.IllegalMoveError:
        raise MoveRejected(text, f"{candidate} is not a legal move in this position.") from None
    except chess.InvalidMoveError:
        raise MoveRejected(text, f"{candidate} {_READ_HELP}") from None


def game_outcome(board: chess.Board) -> GameOutcome | None:
    """How the Game in ``board`` has ended, or ``None`` while it goes on."""
    outcome = board.outcome(claim_draw=True)
    if outcome is None:
        return None
    return GameOutcome(outcome.result(), _TERMINATIONS[outcome.termination], outcome.winner)


def forfeit_outcome(forfeiting: chess.Color) -> GameOutcome:
    """The Game lost by the side whose Turn was forfeited."""
    winner = not forfeiting
    return GameOutcome("1-0" if winner == chess.WHITE else "0-1", Termination.FORFEIT, winner)


def replay(start_fen: str, moves_uci: Iterable[str]) -> chess.Board:
    """The position after playing the recorded Moves (UCI) from ``start_fen``."""
    board = chess.Board(start_fen)
    for uci in moves_uci:
        board.push_uci(uci)
    return board


def game_pgn(start_fen: str, moves_uci: Iterable[str], result: str, headers: dict[str, str]) -> str:
    """The Game as PGN. A non-standard start position is written with SetUp/FEN headers."""
    game = chess.pgn.Game.from_board(replay(start_fen, moves_uci))
    for name, value in headers.items():
        game.headers[name] = value
    game.headers["Result"] = result
    return str(game)
