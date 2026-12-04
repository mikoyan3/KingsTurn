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
