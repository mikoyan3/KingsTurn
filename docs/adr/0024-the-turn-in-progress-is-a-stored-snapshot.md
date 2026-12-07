# 0024. The Turn in progress is a stored snapshot, replaced as the Turn goes

- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue / PR:** #123 (from #14, follow-up to #20)

## Context

The Game viewer's "thinking…" indicator should list the tool calls of the Turn being played (product
design §3). A Turn was stored only when it ended, so `GET /api/games/{id}` could say nothing about it.
The worker runs in the API process today, but ADR-0019 and #35 plan to move it out (for example into
a Container Apps Job), and an API restart would lose anything held only in memory.

## Decision

- **Store a snapshot.** A new table `turns_in_progress` holds at most one row per Game: the ply, the
  colour, the Agent, the number of model calls so far and the tool calls so far (one JSONB list with
  the `tool_calls` fields, text NUL-replaced as in ADR-0017). The Agent loop hands the Turn as it
  stands to an `on_progress` callback after every model call and tool call; the runner passes it to
  the Game lifecycle, which upserts the row through `GameRepository.save_turn_in_progress`.
- **It is not a Turn.** `add_turn` and `close_game` delete the row in their own transaction, so a
  reader sees either the Turn in progress or the stored Turn, never both. The read model and
  `GET /api/games/{id}` serve it in a separate `turn_in_progress` field; `turns` and every total keep
  their meaning. A Game that is not `running` gains no snapshot.
- **Best effort.** A failure to save the snapshot is logged and never raised into the Turn: a view for
  a reader must not abort a Game that is playing well.
- **The sweep discards it.** An orphaned Game is closed as before (ADR-0016, #100, #119); closing it
  deletes the snapshot. The interrupted Turn keeps only the `orphaned` event.

## Alternatives considered

- **Keep the Turn in progress in the worker's memory** and let the API ask the worker: no migration,
  but it works only while worker and API share a process (not after #35) and is lost on restart.
- **Write partial Turn rows into `turns`** with no outcome yet: one table, but every reader of
  `turns` (the sweep, the read model, the Export bundle, the analysis) would have to learn to skip
  them, and a `turns` row would no longer always be a finished Turn.
- **Store the interrupted Turn's calls when the sweep aborts a Game:** the trace would keep the model
  calls that were made (and possibly billed) before the worker died. It needs the snapshot to carry
  the full model calls with their raw request, response and cost, so it was left as a follow-up.

## Consequences

- One small write per model call and per tool call, each locking the Game row briefly (as `add_turn`
  does). Negligible next to a model call.
- The snapshot is transient: it is never exported or analysed. The stored Turn remains the record.
- Migration `0008` is expand-only (ADR-0018): the previous release neither reads nor writes the table.
- Model calls of a Turn interrupted by a dead worker are still lost from the trace (see above).

## Amendment (2026-12-07, #131): the sweep keeps the interrupted Turn

The decision "the sweep discards it" is replaced. The snapshot now also holds the full Turn record (Turn
message, model calls with raw request, response, tokens and cost, tool calls, infrastructure events) in a
nullable `turn_record` column (migration `0009`, expand-only). `running_games()` returns it as
`RunningGame.turn_in_progress`, and when the sweep aborts an Orphaned Game it stores that record as the
interrupted Turn, followed by the `orphaned` event. The model calls made before the worker died, which may
have been billed, now stay in the trace and in the Game's cost.

- **Text, not JSONB.** `json.dumps` writes a NUL as an escape sequence, which a text column accepts. The real
  NUL therefore survives until the Turn is stored, where it is replaced and flagged like any other (ADR-0017).
  JSONB would have needed the replacement up front and lost the flag.
- **Still aborted.** A record that had already accepted a move or reached a Forfeit is stored as aborted, with
  no move: the worker died within milliseconds of storing it, and a Turn that was never stored never counts
  as played. Honouring the recorded ending would add sweep branches for that tiny window.
  Aborting clears the move and any Forfeit reason, so the stored Turn never claims either.
- **Fallback.** With no saved record (no model call yet, or a row from the #123 release), the interrupted
  Turn is empty, as before. So is a record that cannot be read (corrupt, or written before a record field
  was renamed): it is logged and ignored, so one bad row never stops the sweep from closing its Game.
- The last saved state is after the last model call or tool call, so a model call in flight when the
  worker died is still lost.

The alternative "store the interrupted Turn's calls" listed above is thereby adopted, and the consequence
"model calls of a Turn interrupted by a dead worker are still lost" no longer holds.
