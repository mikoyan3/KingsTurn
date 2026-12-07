"""The opening book behind ``lookup_opening``: fixed, published and versioned (ADR-0009).

The one exception to the giveaway rule, kept in its own layer (``+book``): names and moves from a
published book, never results, win rates or engine judgement. The book is the Lichess
chess-openings dataset (CC0), vendored unchanged at one commit in ``opening_book_data/``; changing
it is a new ``+book`` layer version (docs/thesis/experiments.md).

A position is *in the book* if it lies on any book line, at its end or on the way there. Positions
are compared by EPD (placement, side to move, castling rights, a legal en passant square), so a
line reached by a transposition counts. A book line names the position it ends in; a position on
the way is named after the last named position of the Game that led to it.
"""

import functools
from collections.abc import Iterable
from dataclasses import dataclass
from importlib.resources import files

import chess

OPENING_BOOK_VERSION = "lichess-org/chess-openings@48a8c0e733facfdc9a3723fe882e51ec28014074"
"""The book's source and the commit vendored (2026-11-20)."""


@dataclass(frozen=True)
class BookOpening:
    """The opening a book line names: its ECO code and its name."""

    eco: str
    name: str


@dataclass(frozen=True)
class BookPosition:
    """A position found in the book: its opening, if named yet, and the book moves from it."""

    opening: BookOpening | None
    book_moves: tuple[chess.Move, ...]


@dataclass(frozen=True)
class BookLine:
    """One line of the book: the opening it names and its moves in SAN from the start."""

    eco: str
    name: str
    sans: tuple[str, ...]


class OpeningBook:
    """A set of book lines, looked up by position."""

    def __init__(self, lines: Iterable[BookLine]) -> None:
        self._positions: set[str] = set()
        self._named: dict[str, BookOpening] = {}
        for line in lines:
            board = chess.Board()
            self._positions.add(board.epd())
            for san in line.sans:
                board.push_san(san)
                self._positions.add(board.epd())
            # Two lines ending in one position (a transposition): the first one names it.
            self._named.setdefault(board.epd(), BookOpening(line.eco, line.name))

    def lookup(self, board: chess.Board) -> BookPosition | None:
        """``board``'s position in the book, or ``None`` if it is not in the book."""
        if board.epd() not in self._positions:
            return None
        book_moves = []
        after = board.copy(stack=False)
        for move in board.legal_moves:
            after.push(move)
            if after.epd() in self._positions:
                book_moves.append(move)
            after.pop()
        return BookPosition(opening=self._opening(board), book_moves=tuple(book_moves))

    def _opening(self, board: chess.Board) -> BookOpening | None:
        """The name of ``board``'s position, else of the last named position before it."""
        earlier = board.copy()
        while True:
            opening = self._named.get(earlier.epd())
            if opening is not None or not earlier.move_stack:
                return opening
            earlier.pop()


def read_lines(tsv: str) -> Iterable[BookLine]:
    """The lines of one chess-openings TSV file (``eco``, ``name``, ``pgn``; a header first)."""
    for row in tsv.splitlines()[1:]:
        if not row.strip():
            continue
        eco, name, pgn = row.split("\t")
        sans = tuple(token for token in pgn.split() if not token.endswith("."))
        yield BookLine(eco=eco, name=name, sans=sans)


@functools.cache
def lichess_opening_book() -> OpeningBook:
    """The vendored book (``OPENING_BOOK_VERSION``), read once per process."""
    data = files("kingsturn.domain").joinpath("opening_book_data")
    return OpeningBook(
        line
        for part in "abcde"
        for line in read_lines(data.joinpath(f"{part}.tsv").read_text(encoding="utf-8"))
    )
