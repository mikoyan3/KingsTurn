# 0010. A forfeited Turn loses the Game; no wall-clock limits

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Agents can fail inside a Turn: illegal moves, malformed tool calls, or never submitting a move. Every
Agent in a comparison needs the same limits, and failures must not contaminate the measures. Quota
differs a lot between Models (20K vs 5,000K tokens/min), so latency is not under the Agent's control.

## Decision

- Each Harness version carries a **Turn budget**. Defaults:
  - 15 model calls per Turn;
  - 8K output tokens per call for non-reasoning Models and 16K for reasoning Models (including hidden
    reasoning);
  - 3 Illegal move attempts per Turn;
  - 3 Malformed tool calls per Turn;
  - 500-character Notes.
- An illegal `submit_move` does not end the Turn. The Agent is told why the move is illegal and may try
  again, up to the per-Turn limit.
- Exceeding any limit **forfeits** the Turn, and a forfeited Turn **loses the Game**. The forfeit reason
  is recorded.
- There are **no wall-clock limits**. Latency is recorded as a measure only.
- Provider failures (rate limits, 5xx errors, timeouts) are retried with backoff. They are never charged
  to the Agent and are logged as infrastructure events.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Play a random legal move on forfeit and continue | More data per Game, but random moves contaminate both the result and the move-quality measures. |
| A per-Game allowance (e.g. 5 failures per Game) instead of per-Turn limits | Briefly considered. The owner kept the per-Turn limits once it was clear that one illegal attempt does not end the Turn. |
| Time controls per Turn or Game | Would penalise low quota and provider load, not the Model. |

## Consequences

- Weak Agents produce short Games. That is reported as a finding, not hidden.
- Reducing Illegal move attempts is an explicit goal of Harness refinement (prompts, tools, error
  feedback), studied through Harness versions.
