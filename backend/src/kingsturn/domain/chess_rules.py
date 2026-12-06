"""Chess rules as KingsTurn applies them, on top of python-chess (ADR-0002).

- ``read_move``: what a ``submit_move`` means. SAN or UCI is accepted; anything else is an Illegal
  move attempt with a reason the Agent is told. Each reason is its own code path (no piece on the
  origin square, no piece that can make the move, a blocked pawn or slider, the king left in check,
  ambiguous, unreadable) so that a stored Illegal move kind can be derived from it later (#79).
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

_SAN_PIECES = {
    "K": chess.KING,
    "Q": chess.QUEEN,
    "R": chess.ROOK,
    "B": chess.BISHOP,
    "N": chess.KNIGHT,
}


def _san_target(candidate: str) -> str | None:
    """The destination square a SAN move names (``"d8"`` in ``"Qxd8+"``), if it names one."""
    body = candidate.rstrip("+#!?")
    if len(body) >= 3 and body[-2] in "abcdefgh" and body[-1] in "12345678":
        return body[-2:]
    return None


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
                f"{candidate} is not a legal move: it would leave your king in check.",
            ) from None
        piece = board.piece_at(move.from_square)
        if piece is None or piece.color != board.turn:
            origin = chess.square_name(move.from_square)
            raise MoveRejected(
                text, f"{candidate} is not a legal move: you have no piece on {origin}."
            ) from None
        if move.promotion is None and board.is_legal(
            chess.Move(move.from_square, move.to_square, chess.QUEEN)
        ):
            example = f"{candidate}q"
            raise MoveRejected(
                text,
                f"{candidate} is not a legal move: a pawn reaching the last rank must name its "
                f"promotion piece (e.g. {example}).",
            ) from None
        if piece.piece_type == chess.PAWN and chess.square_file(
            move.from_square
        ) == chess.square_file(move.to_square):
            blocker = _first_occupied(board, move.from_square, move.to_square)
            if blocker is not None:
                raise MoveRejected(
                    text,
                    f"{candidate} is not a legal move: your pawn on "
                    f"{chess.square_name(move.from_square)} is blocked by the "
                    f"{_describe(board, blocker)} on {chess.square_name(blocker)}.",
                ) from None
        slide_blocker = _slide_blocker(board, move.from_square, move.to_square)
        if slide_blocker is not None:
            raise MoveRejected(
                text,
                f"{candidate} is not a legal move: your {chess.piece_name(piece.piece_type)} "
                f"on {chess.square_name(move.from_square)} is blocked by the "
                f"{_describe(board, slide_blocker)} on {chess.square_name(slide_blocker)}.",
            ) from None
        occupant = board.piece_at(move.to_square)
        if occupant is not None and occupant.color == board.turn:
            raise MoveRejected(
                text,
                f"{candidate} is not a legal move: {chess.square_name(move.to_square)} is "
                f"occupied by your own {chess.piece_name(occupant.piece_type)}.",
            ) from None
        raise MoveRejected(
            text,
            f"{candidate} is not a legal move: your {chess.piece_name(piece.piece_type)} on "
            f"{chess.square_name(move.from_square)} cannot move to "
            f"{chess.square_name(move.to_square)}.",
        ) from None


def _disambiguation_example(board: chess.Board, candidate: str) -> str:
    """``"Rae1"`` for an ambiguous ``Re1``: the SAN with the origin file of one candidate piece."""
    piece_type = _SAN_PIECES.get(candidate[0])
    target = _san_target(candidate)
    if piece_type is None or target is None:
        return "Nhg3"
    square = chess.parse_square(target)
    origins = sorted(
        move.from_square
        for move in board.legal_moves
        if move.to_square == square and board.piece_type_at(move.from_square) == piece_type
    )
    return f"{candidate[0]}{chess.square_name(origins[0])[0]}{target}"


def _pseudo_legal_by(board: chess.Board, piece_type: chess.PieceType, target: str) -> bool:
    """Whether a ``piece_type`` piece could reach ``target`` but for the king's safety."""
    square = chess.parse_square(target)
    return any(
        move.to_square == square
        and board.piece_type_at(move.from_square) == piece_type
        and not board.is_legal(move)
        for move in board.pseudo_legal_moves
    )


def _slide_blocker(board: chess.Board, origin: chess.Square, target: chess.Square) -> int | None:
    """The piece standing between a rook, bishop or queen on ``origin`` and ``target``, if any."""
    piece = board.piece_at(origin)
    if piece is None or piece.piece_type not in (chess.ROOK, chess.BISHOP, chess.QUEEN):
        return None
    on_empty_board = chess.Board(None)
    on_empty_board.set_piece_at(origin, piece)
    if target not in on_empty_board.attacks(origin):
        return None
    between = sorted(
        chess.SquareSet(chess.between(origin, target)),
        key=lambda sq: chess.square_distance(origin, sq),
    )
    return next((sq for sq in between if board.piece_at(sq) is not None), None)


def _san_pawn_push(board: chess.Board, candidate: str) -> tuple[chess.Square, chess.Square] | None:
    """The pawn a SAN push like ``a5`` means and the piece that blocks it, if one does."""
    target_name = candidate.rstrip("+#!?")
    if len(target_name) != 2:
        return None
    target = chess.parse_square(target_name)
    step = -8 if board.turn == chess.WHITE else 8
    for origin in (target + step, target + 2 * step):
        if 0 <= origin < 64 and board.piece_at(origin) == chess.Piece(chess.PAWN, board.turn):
            blocker = _first_occupied(board, origin, target)
            return (origin, blocker) if blocker is not None else None
    return None


def _first_occupied(board: chess.Board, origin: chess.Square, target: chess.Square) -> int | None:
    """The first occupied square after ``origin``, up to and including ``target``."""
    for square in [*chess.SquareSet(chess.between(origin, target)), target]:
        if board.piece_at(square) is not None:
            return int(square)
    return None


def _describe(board: chess.Board, square: chess.Square) -> str:
    """``"white pawn"`` for the piece on ``square``."""
    piece = board.piece_at(square)
    if piece is None:
        return "empty square"
    return f"{chess.COLOR_NAMES[piece.color]} {chess.piece_name(piece.piece_type)}"


def _parse_san(board: chess.Board, text: str, candidate: str) -> chess.Move:
    try:
        return board.parse_san(candidate)
    except chess.AmbiguousMoveError:
        raise MoveRejected(
            text,
            f"{candidate} is ambiguous: more than one piece can make it. "
            f"Add the origin file or rank (e.g. {_disambiguation_example(board, candidate)}).",
        ) from None
    except chess.IllegalMoveError:
        piece_type = _SAN_PIECES.get(candidate[0])
        target = _san_target(candidate)
        if (
            piece_type is not None
            and target is not None
            and not board.pieces(piece_type, board.turn)
        ):
            name = chess.piece_name(piece_type)
            raise MoveRejected(
                text,
                f"{candidate} is not a legal move: none of your pieces can move to {target} "
                f"as named (you have no {name}).",
            ) from None
        if target is not None and _pseudo_legal_by(board, piece_type or chess.PAWN, target):
            raise MoveRejected(
                text, f"{candidate} is not a legal move: it would leave your king in check."
            ) from None
        if piece_type in (chess.ROOK, chess.BISHOP, chess.QUEEN) and target is not None:
            for origin in board.pieces(piece_type, board.turn):
                slide_blocker = _slide_blocker(board, origin, chess.parse_square(target))
                if slide_blocker is not None:
                    raise MoveRejected(
                        text,
                        f"{candidate} is not a legal move: your {chess.piece_name(piece_type)} "
                        f"on {chess.square_name(origin)} is blocked by the "
                        f"{_describe(board, slide_blocker)} on {chess.square_name(slide_blocker)}.",
                    ) from None
        pawn_push = _san_pawn_push(board, candidate)
        if pawn_push is not None:
            origin, blocker = pawn_push
            raise MoveRejected(
                text,
                f"{candidate} is not a legal move: your pawn on {chess.square_name(origin)} is "
                f"blocked by the {_describe(board, blocker)} on {chess.square_name(blocker)}.",
            ) from None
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
