"""Game phases (#32, research design §19): opening, middlegame or endgame, from a position alone.

A Move's phase is the phase of the position before it. The endgame is decided by material, so a
Game that starts from a suite position, or trades down early, is judged by what is on the board:

- **endgame**: at most six queens, rooks, bishops and knights left, both sides together (the
  material rule of Lichess's game divider);
- **opening**: otherwise, up to and including move 10;
- **middlegame**: everything else.
"""

from enum import StrEnum

import chess

ENDGAME_MAX_PIECES = 6
"""The most queens, rooks, bishops and knights, both sides together, an endgame has."""
OPENING_LAST_MOVE = 10
"""The last move number of the opening."""

_PIECES = (chess.QUEEN, chess.ROOK, chess.BISHOP, chess.KNIGHT)


class GamePhase(StrEnum):
    """A phase of the Game. The values are served by the API."""

    OPENING = "opening"
    MIDDLEGAME = "middlegame"
    ENDGAME = "endgame"


def game_phase(fen: str) -> GamePhase:
    """The phase of the Game in the position ``fen``."""
    board = chess.Board(fen)
    pieces = sum(len(board.pieces(piece, color)) for piece in _PIECES for color in chess.COLORS)
    if pieces <= ENDGAME_MAX_PIECES:
        return GamePhase.ENDGAME
    if board.fullmove_number <= OPENING_LAST_MOVE:
        return GamePhase.OPENING
    return GamePhase.MIDDLEGAME
