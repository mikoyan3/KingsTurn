# 0016. A model call that fails for good aborts the Game without a result

- **Status:** Accepted
- **Date:** 2026-12-04
- **Issue / PR:** #18

## Context

ADR-0010 says Provider failures are retried with backoff and never charged to the Agent. The Foundry
adapter retries within bounds (#42), but a call can still fail for good: the Provider stays unavailable,
the quota is exhausted, the Provider rejects the request (400/422), it answers with a body that is not a
completion (`MalformedResponse`), or KingsTurn's credentials are wrong. The Agent loop must decide what
such a Turn means for the Game. A forfeit would charge the Agent for something it did not do. Retrying
forever would hang the Game.

## Decision

- Any model call that ends in `ProviderUnavailable`, `ModelRequestRejected` (including
  `MalformedResponse`) or `ModelClientNotConfigured` ends the Turn with outcome **aborted**. The failure
  is stored as an infrastructure event on that Turn, with whatever raw request and body exist.
- An aborted Turn ends the Game with status **aborted**: no result, no winner, not counted in any
  Experiment result. Its Turns and trace stay stored.
- The failed call does not count against the Agent's model-call budget.

### Amendment (#54): internal errors abort the Game too

- Any other exception raised while a Turn is played (a KingsTurn bug, an MCP tool-server fault, a Turn
  message template the Harness version cannot render) also aborts the Turn and the Game. It is logged
  with its traceback and stored as an infrastructure event of kind `internal_error` with the message
  `"<ExceptionType>: <message>"`; the trace up to the failure is kept. An exception group with one
  member (anyio task groups wrap errors) is reported as that member.
- What the event keeps (#59): the exception type and at most 500 characters of its message, followed by
  `… [truncated: N characters in all]` when cut. The full message and traceback go only to the log. An
  exception's text can be a whole SQL statement with parameters or a response body; the trace is
  research data read through the API and exported with Experiments, so it gets a bounded summary, and
  the log (not exported) keeps the detail. Secrets are not scrubbed: KingsTurn's own exceptions do not
  carry keys (credentials travel in headers, not messages), the API is behind the single-researcher
  sign-in (ADR-0013), and the bound limits how much any one message can expose. A NUL in the message is
  stored as ␀ like any other text (ADR-0017).
- An error while *storing* the Game (`add_turn`, `finish_game`) cannot be trusted to be recorded: the
  runner marks the Game aborted on a best-effort basis and re-raises, so the request fails with 500.
- A Game therefore never stays `running` once `play_game` has returned or raised; only a killed
  process can leave one behind (the background runner, #19, has to sweep those).
- `asyncio.CancelledError` and other `BaseException`s are not caught: shutdown is not an error.
- Exception (#58): if the Turn's move was already accepted when the error is raised (e.g. the MCP tool
  session fails to close), the move stands and the Game plays on; the error is still logged and stored
  as an `internal_error` event on that Turn. The Agent did its part, so its Turn is not thrown away.
  Since #370 a Forfeit that was already decided stands in the same way.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Forfeit the Turn | Charges the Agent for infrastructure; ADR-0010 forbids it. |
| Count a `MalformedResponse` as a Malformed tool call | It may be the Model's doing, but it may equally be a gateway or Provider bug; attribution is uncertain, so it must not decide a Game. Revisit if real runs show it is common for one Model. |
| Pause and resume the Game later | Needs the background runner (#19) and resumable state. Possible later: aborted Games keep every Turn, so a resume can start from the last stored position. |

## Consequences

- Game results only ever reflect Agent behaviour. Aborted Games are visible and counted separately, so
  a Model whose Provider is unreliable shows up as many aborts, not as many losses.
- A Game pair with an aborted Game is incomplete; scheduling (#26) has to replay it.

### Amendment (#68): the worker aborts Games a dead process left running

- When the Game worker starts, before it claims any work, it aborts every Game stored as `running`
  (`application/game_sweep.py`, called from `GameWorker.run_forever`). A Game is `running` only while a
  process plays it; a killed process, or the shutdown cancellation that deliberately leaves a Game
  `running` (#66), would otherwise leave it for ever.
- **Orphan rule:** with a single worker, every Game `running` at start-up is orphaned, because the only
  process that could have been playing it is the one that has just started. `queued` Games have no claim
  yet (the claim sets `running` atomically) and are left to be played.
- **Limit of the rule:** once several workers or API replicas exist (#35, or more than one uvicorn
  process or Container App replica), "running at start-up" is no longer proof: another live worker may
  own that Game, and the sweep would abort a Game being played. Before the sweep may run in more than
  one process it needs an owner id on the claim plus a lease or heartbeat, so a Game is orphaned only
  when its owner is gone or silent.
- **How it is recorded:** an aborted Game is a Game whose last Turn is aborted with an infrastructure
  event (above), so the sweep follows that model instead of adding a Game-level column: the Turn that
  was under way is stored as an aborted Turn (ply and side from the position after the stored moves, no
  model calls, empty Turn message) carrying an event of kind `orphaned`. If the process died after
  storing an aborted Turn but before closing the Game, that Turn already exists and the `orphaned` event
  is appended to it. No migration. The event is `possibly_billed`: the lost model call may have been
  billed, and its tokens were never recorded.
- The Game gets result `*` and a PGN of the moves stored so far, like any aborted Game; it is not
  counted in Experiment results, and scheduling (#26) replays the pair.
- Each Game is aborted in one transaction (lock, check still `running`, store Turn, set status), so
  the sweep is idempotent: a second run finds nothing, and finished, aborted and queued Games are
  never touched. One Game is logged per line (`Swept orphaned Game <id>`). A failed sweep is logged
  and does not stop the worker; the Games stay `running` for the next start.
- **Known case where the single-worker assumption breaks: rollout overlap.** A rollout is not atomic
  (ADR-0018): `az containerapp update` starts the new revision while the old one still runs, so for a
  while two workers exist even with one replica. The new revision's sweep aborts the Game the old
  revision is still playing. The guard: `add_turn`, `finish_game` and `abort_game` lock the Game row and
  write only while it is `running`; otherwise they raise `GameNoLongerRunning` and store nothing. The old
  runner then stops, logs one warning ("closed by another worker (swept); stopping") and does not try to
  close the Game again; its worker carries on with the next Game. The live Game is lost (aborted, and
  replayed by scheduling, #26), but never corrupted: an `aborted` Game cannot gain Turns or flip to
  `finished`. The overlap loses at most the Games in play during a deploy; a lease/heartbeat (#35) would
  remove even that.

### Amendment (2026-12-07, #100): a Forfeit stored before its Game is closed finishes the Game

- **Why:** a Forfeit ends a Game by the rules (ADR-0010). The runner stores the Forfeit Turn first and
  finishes the Game second, so a process that died in between left a Game the rules had already
  decided. The #68 sweep counted stored Turns against moves, took every Turn without a move for an
  aborted one, and aborted that Game with an `orphaned` event on the Forfeit Turn. So the Game was
  dropped from Experiment results when it should have counted as a loss.
- **The rule:** the sweep decides from the stored outcome of the Game's last stored Turn, not from
  counts:
  - last Turn a **Forfeit** → the Game is **finished** as a loss for the forfeiting side (the Turn's
    colour: the side to move after the stored moves), with result `1-0` or `0-1`, termination
    `forfeit`, the Forfeit's reason as stored, and the PGN the runner builds for a Forfeit. No
    `orphaned` event is added: the Forfeit Turn is complete;
  - last Turn **aborted** → as before: the `orphaned` event is added to that Turn and the Game is
    aborted;
  - otherwise (a Move, or no Turn yet) → as before: an interrupted aborted Turn is stored and the Game
    is aborted. Since #131 that Turn is the Turn in progress as last saved, with its calls (ADR-0024).
- **One transaction, still idempotent:** the Forfeit case closes the Game with the repository's
  `finish_game`, which locks the row, refuses a Game that is not `running` (`GameNoLongerRunning`) and
  writes nothing then. The sweep reads that refusal as "already closed", so a second sweep, or a sweep
  racing another one, changes nothing.
- **Not covered:** a Game whose last stored Move ended it (mate, or a draw by the rules) and whose
  worker died before closing it is still aborted by the third case. The #100 ticket does not cover it;
  it is the same kind of loss and is left open for a decision. **Resolved by the #119 amendment below.**
- **No migration:** Games already swept as aborted in this situation keep their stored state. No
  schema change; `GameRepository.running_games` now reports the last stored Turn's outcome and Forfeit
  reason instead of a count of stored Turns.

### Amendment (2026-12-07, #119): a Move that ended the Game finishes it

- **Why:** the runner checks the rules after every Move and finishes the Game at once. A process that
  died after storing a Move that ended the Game (mate, stalemate, insufficient material, the 75-move or
  fivefold rule, or a threefold or fifty-move claim) and before closing it left a Game the rules had
  already decided. The #100 amendment left that case open; the sweep aborted it, so it dropped out of
  Experiment results like a Forfeit did before #100.
- **The rule:** the sweep reads the last stored Turn's outcome as before. When it is a **Move**, the
  sweep replays the stored moves from the Game's start FEN and asks the same question the runner asks
  after each Move, through the same function (`game_outcome`, which claims draws as the runner does). If
  the position is over by the rules, the Game is **finished** with that result, termination and winner,
  and the PGN the runner writes, through the same `finish_by_rules` call. No `orphaned` event is added:
  the Move is complete. If the position is not over, the sweep aborts the Game exactly as before.
- **Still idempotent:** the close goes through the repository's locked `close_game`, which refuses a Game
  that is no longer `running` (`GameNoLongerRunning`); the sweep reads that refusal as "already closed",
  so a second sweep, or a sweep racing another one, changes nothing.
- **No migration and no port change:** Games already aborted this way keep their stored state.
  `RunningGame` already reports the stored moves and the last Turn's outcome, so the repository port and
  both adapters are unchanged.
