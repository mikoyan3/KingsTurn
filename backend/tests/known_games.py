"""Known Games and positions of the tests: one copy of each, shared by the suite (#162).

Fool's mate is the shortest decisive Game: White plays two weakening moves and Black mates on move
two. ``FOOLS_MATE_LINES`` are the scripted Referee's lines for each of its positions before the
mate, from the mover's view, for the fake Referee (``fakes.FakeReferee``).
"""

import chess

from kingsturn.domain.move_quality import EngineLine, Evaluation

FOOLS_MATE = ["f3", "e5", "g4", "Qh4#"]
"""Fool's mate in SAN, as the fake Model submits it."""
FOOLS_MATE_UCI = ["f2f3", "e7e5", "g2g4", "d8h4"]
"""The same moves in UCI, as a Game evaluation lists them."""


def fen_after(*moves: str) -> str:
    """The FEN after the given UCI moves from the start position."""
    board = chess.Board()
    for move in moves:
        board.push_uci(move)
    return board.fen()


def position(fen: str, *sans: str) -> chess.Board:
    """The board at ``fen`` after the moves ``sans`` (SAN), which become its move history."""
    board = chess.Board(fen)
    for san in sans:
        board.push_san(san)
    return board


def cp(value: int) -> Evaluation:
    """A centipawn Evaluation."""
    return Evaluation(centipawns=value)


FOOLS_MATE_LINES = {
    fen_after(): (EngineLine("e2e4", cp(30)), EngineLine("d2d4", cp(25))),
    fen_after("f2f3"): (EngineLine("e7e5", cp(60)), EngineLine("d7d5", cp(55))),
    fen_after("f2f3", "e7e5"): (EngineLine("e2e4", cp(-50)), EngineLine("d2d4", cp(-55))),
    fen_after("f2f3", "e7e5", "g2g4"): (
        EngineLine("d8h4", Evaluation(mate=1)),
        EngineLine("b8c6", cp(300)),
    ),
}
