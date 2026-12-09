# 0025. The opening book is the Lichess chess-openings dataset, vendored in the domain

- **Status:** Accepted; amended 2026-12-08 by #168 (see "Amendment" below)
- **Date:** 2026-12-07
- **Issue / PR:** #23

## Context

ADR-0009 allows one exception to the giveaway rule: `lookup_opening` may return names and moves from a
fixed, published opening book. It did not say which book. The book decides what `lookup_opening`
answers, so it is part of the `+book` layer's version and must be reproducible years later. It must also
avoid what the giveaway rule forbids: results, frequencies or win rates.

## Decision

- The book is **[lichess-org/chess-openings](https://github.com/lichess-org/chess-openings)** (CC0-1.0),
  commit `48a8c0e733facfdc9a3723fe882e51ec28014074` (2026-11-20): 3,865 lines of ECO code, name and moves
  in SAN.
- Its five TSV files are **vendored unchanged** in `backend/src/kingsturn/domain/opening_book_data/`,
  with the dataset's licence, and shipped in the wheel. `OPENING_BOOK_VERSION` names the commit. Changing
  the files is a new `+book` layer version.
- The book lives in the **domain** (`kingsturn/domain/opening_book.py`), read once per process from package
  data, like the Price table's fixed data. It is static reference data, not infrastructure: no port, no
  adapter and no wiring through the Game runner.

## Alternatives considered

| Option | Why not |
| --- | --- |
| A Polyglot `.bin` book | No opening names, and its move weights come from game results and frequencies, which ADR-0009 forbids. |
| Download the book at build or start-up | The thesis could not be reproduced if the source moved or changed; the vendored files are small (~395 KB). |
| An `OpeningBook` port with an adapter | Adds wiring through the Agent loop, runner and worker for data that never varies between deployments. A different book is a new layer version, not a different adapter. |

## Consequences

- `lookup_opening`'s answers depend only on the position, the Game's moves and the vendored files.
- The first `lookup_opening` call in a process parses the book (about 3–4 s in the dev container). It runs
  inside the Turn, on the worker's event loop. If that matters once Games run in parallel, warm the book
  at start-up.
- The dataset is CC0, so vendoring it needs no attribution. It is still cited in `experiments.md`.

## Amendment (2026-12-08, #168): the book is read at the edge

The standards audit (`docs/reviews/2026-12-standards-audit.md`, GEN-9 / PY-11) found that reading package
files inside the domain breaks ADR-0002's "no I/O" rule. What changed:

- The domain keeps the book's logic: `OpeningBook`, `BookLine` and `read_lines` in
  `kingsturn/domain/opening_book.py` parse the text they are given and look positions up. They read no files.
- Reading the vendored files moved to `kingsturn/adapters/opening_book.py` (`lichess_opening_book()`,
  still once per process, and `OPENING_BOOK_VERSION`). The TSV files and the licence moved, unchanged, to
  `kingsturn/adapters/opening_book_data/`.
- The book reaches the Tools through the MCP adapter, not a new port: `McpToolServer` holds the book, and
  its `+book` layer passes it to `TurnTools.lookup_opening(book)`. The Agent loop, Game runner and Game
  worker still carry no book, so the "no wiring through the Game runner" part of the decision stands.
- `lookup_opening`'s text and the `+book` layer version are unchanged.
- The first `McpToolServer()` in a process now reads the book when it is built, not at the first
  `lookup_opening` call. That is the warm-up the Consequences above suggested.

A test (`test_the_domain_performs_no_file_io` in `backend/tests/test_dependency_rule.py`) keeps file
system imports and file-reading calls out of the domain.
