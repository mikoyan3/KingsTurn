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
