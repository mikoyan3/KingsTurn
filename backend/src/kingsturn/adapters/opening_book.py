"""The vendored Opening book, read from package data at the edge (ADR-0025, #168).

The book is the Lichess chess-openings dataset (CC0), vendored unchanged at one commit in
``opening_book_data/``; changing it is a new ``+book`` layer version (docs/thesis/experiments.md).
The domain's ``OpeningBook`` looks positions up and parses the files' text; reading the files is
this adapter's job, because the domain performs no I/O (ADR-0002).
"""

import functools
from importlib.resources import files

from kingsturn.domain.opening_book import OpeningBook, read_lines

OPENING_BOOK_VERSION = "lichess-org/chess-openings@48a8c0e733facfdc9a3723fe882e51ec28014074"
"""The book's source and the commit vendored (2026-11-20)."""

BOOK_FILES = tuple(f"{part}.tsv" for part in "abcde")
"""The dataset's files, in reading order: the first line to name a position names it."""


@functools.cache
def lichess_opening_book() -> OpeningBook:
    """The vendored book (``OPENING_BOOK_VERSION``), read once per process."""
    book_directory = files("kingsturn.adapters").joinpath("opening_book_data")
    return OpeningBook(
        line
        for name in BOOK_FILES
        for line in read_lines(book_directory.joinpath(name).read_text(encoding="utf-8"))
    )
