# 0021. A Game is read through one read model, built from the stored trace

- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue / PR:** #105 (spec #91)
- **Amended by:** [ADR-0022](0022-http-adapter-reads-through-ports-and-generated-illegal-move-kinds.md):
  the Illegal move kind list in the API docs is generated from the enumeration, superseding the last
  consequence below

## Context

A Game's trace is declared several times: the write-side Turn record, the tables, the row mapping,
the HTTP response models and the migrations (spec #91). Writes go through the domain. Reads did not:
the repository handed the HTTP adapter database rows, the response models read column names, and the
HTTP adapter computed the cost of each Turn and of the Game itself. The planned Export bundle needs
the same data, so a second copy of that arithmetic would have been the next one.

Three facts exist only on the read side: the NUL-replaced flags (ADR-0017), which storage computes
while it writes; the Turn totals, which the domain works out and storage copies into columns; and the
cost totals with their Price table versions.

## Decision

The Game repository port has a read operation, `read_game(game_id)`, which returns a **Game read
model** (`application/game_read_model.py`, CONTEXT.md): frozen values for the Game header, its Agents,
its Turns, their model calls, tool calls and Infrastructure events, each with its NUL-replaced flag. The
read model computes the cost of each Turn and of the Game (the existing rule: unknown if any part is
unknown) and the sorted Price table versions. Each adapter builds it: the Postgres adapter from rows (in
one mapping function, which is also where NUL flags come from), the in-memory test double from its
stored records.

The HTTP adapter builds its Game response from the read model and does no arithmetic. Its JSON, its
key order and the OpenAPI document are unchanged.

The totals stored as columns (the Turn's model call count, attempt counts and token sums) are kept, and
the read model reads them as stored. Keeping them is the conservative choice: no migration, and the
numbers a Game was recorded with stay the numbers it is read with. Whether the read side should
derive them from the stored calls instead is left open.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Keep returning rows from the repository; compute costs in the HTTP adapter | The HTTP adapter would keep the arithmetic and a second read shape; the Export bundle would copy both. |
| Return the write-side `TurnRecord` from the read | It does not carry what only storage knows (NUL flags, stored totals) and it is the shape the Agent loop writes, not what research reads. |
| Derive the Turn totals on read and drop the columns | A schema change, and it would change how old Games read if the derivation ever differed. Deferred; the columns stay for now. |
| One read model per endpoint | The Export bundle would have to repeat what the Game endpoint already does. |

## Consequences

- A new trace field touches its domain record, its table and migration, its mapping in the Postgres
  adapter, the read model and one line of the HTTP response. The HTTP adapter has no logic to change.
- The read model is part of the port, so the in-memory double must build it too; the contract suite runs
  the read tests on both adapters. NUL replacement is PostgreSQL's guarantee and is tested only there.
- The Turn totals live in two places: the stored columns, and the `TurnRecord` properties they are
  written from. The contract suite asserts that the stored totals read back as the values written, but
  a future change that alters how a total is counted must keep the two in step.
- The Illegal move kind list in the API docs stays written by hand: generating it from the enumeration
  would change the served OpenAPI text.
