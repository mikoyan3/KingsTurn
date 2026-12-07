"""Opening suites: the fixed, published, versioned starting positions of Games (#26).

CONTEXT.md: Opening suite. Not the Opening book (the Knowledge Tool, ``opening_book.py``). Each
Experiment uses one suite, named by its version; Game pairs start from its positions in order
(``games.schedule_game_pairs``). A published suite is never changed: a change is a new version, so
Experiments that share a version share their positions. The list is published in
``docs/thesis/experiments.md``.
"""

from dataclasses import dataclass, field

import chess


@dataclass(frozen=True)
class OpeningPosition:
    """One starting position: a named main line, a few moves deep, and the FEN it reaches."""

    name: str
    moves_san: tuple[str, ...]
    fen: str = field(init=False)

    def __post_init__(self) -> None:
        board = chess.Board()
        for move in self.moves_san:
            board.push_san(move)
        object.__setattr__(self, "fen", board.fen())


@dataclass(frozen=True)
class OpeningSuite:
    """A versioned list of balanced starting positions; the first is the standard position."""

    version: str
    positions: tuple[OpeningPosition, ...]


class UnknownOpeningSuite(LookupError):  # noqa: N818 - domain wording
    """No Opening suite has this version."""


def _line(name: str, moves: str) -> OpeningPosition:
    return OpeningPosition(name, tuple(moves.split()))


OPENING_SUITE_V1 = OpeningSuite(
    version="v1",
    positions=(
        _line("Standard starting position", ""),
        _line("Italian Game, Giuoco Piano", "e4 e5 Nf3 Nc6 Bc4 Bc5"),
        _line("Ruy Lopez, Morphy Defence", "e4 e5 Nf3 Nc6 Bb5 a6"),
        _line("Sicilian Defence, Najdorf", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6"),
        _line("French Defence, Classical", "e4 e6 d4 d5 Nc3 Nf6"),
        _line("Caro-Kann Defence, Classical", "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5"),
        _line("Queen's Gambit Declined", "d4 d5 c4 e6 Nc3 Nf6"),
        _line("Slav Defence", "d4 d5 c4 c6 Nf3 Nf6"),
        _line("King's Indian Defence", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6"),
        _line("Nimzo-Indian Defence", "d4 Nf6 c4 e6 Nc3 Bb4"),
        _line("English Opening, Reversed Sicilian", "c4 e5 Nc3 Nf6"),
        _line("Réti Opening", "Nf3 d5 g3 Nf6 Bg2"),
    ),
)
"""Suite v1 (#26): the standard position plus eleven main lines of common openings, chosen by hand
for being well-known and level. Their balance is not yet measured with the Referee."""

_SUITES = {suite.version: suite for suite in (OPENING_SUITE_V1,)}

DEFAULT_OPENING_SUITE = OPENING_SUITE_V1.version
"""The suite an Experiment uses unless it names another."""


def opening_suite(version: str) -> OpeningSuite:
    """The Opening suite with this version; ``UnknownOpeningSuite`` if there is none."""
    try:
        return _SUITES[version]
    except KeyError:
        raise UnknownOpeningSuite(version) from None
