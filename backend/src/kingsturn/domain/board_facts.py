"""Facts about one position, computed from the rules of chess only (ADR-0009, #168).

The Observe and Calculate Tools report these; they are never an engine's judgement (the giveaway
rule). The Tools word them (``application/turn_tools.py``); this module only computes them.
"""

from dataclasses import dataclass

import chess

PIECE_VALUES = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}
"""The conventional material values; the king has none."""

# python-chess numbers the squares rank by rank, so one rank is this far.
_SQUARES_PER_RANK = 8


def material(board: chess.Board, color: chess.Color) -> int:
    """``color``'s material by ``PIECE_VALUES``."""
    return sum(
        value * len(board.pieces(piece_type, color)) for piece_type, value in PIECE_VALUES.items()
    )


def occurrences(board: chess.Board) -> int:
    """How often the current position has occurred in this Game, counting it now.

    Positions are compared by their EPD (placement, side to move, castling rights and a legal en
    passant square), the same things the repetition rule compares.
    """
    current = board.epd()
    earlier = board.copy()
    count = 1
    while earlier.move_stack:
        earlier.pop()
        count += earlier.epd() == current
    return count


@dataclass(frozen=True)
class Attacker:
    """A piece that attacks a square: pinned to its own king, or taking there en passant."""

    piece_type: chess.PieceType
    square: chess.Square
    pinned: bool = False
    en_passant: bool = False


def attackers(board: chess.Board, color: chess.Color, target: chess.Square) -> tuple[Attacker, ...]:
    """``color``'s pieces attacking ``target``, by square, then any en passant takers.

    A piece pinned to its own king is still listed, marked as pinned. A pawn that can legally take
    the pawn on ``target`` en passant is listed too, marked as such, although it does not attack
    the square itself.
    """
    placement = board.piece_map()
    found = [
        Attacker(placement[origin].piece_type, origin, pinned=board.is_pinned(color, origin))
        for origin in board.attackers(color, target)
    ]
    if color == board.turn and _en_passant_victim(board) == target:
        found.extend(
            Attacker(chess.PAWN, move.from_square, en_passant=True)
            for move in board.legal_moves
            if board.is_en_passant(move)
        )
    return tuple(found)


def _en_passant_victim(board: chess.Board) -> chess.Square | None:
    """The square of the pawn that just moved two squares, if it can be taken en passant."""
    if board.ep_square is None:
        return None
    step = -_SQUARES_PER_RANK if board.turn == chess.WHITE else _SQUARES_PER_RANK
    return board.ep_square + step
