# 0019. Games are queued in the database and played by an in-process worker

- **Status:** Accepted
- **Date:** 2026-12-04
- **Issue / PR:** #66
- **Amended by:** [ADR-0034](0034-the-game-runner-job-plays-one-game-per-execution.md): in Azure a
  Container Apps Job hosts the worker, and a lock allows one worker at a time
- **Amended by:** [ADR-0026](0026-the-game-queue-is-ordered-stoppable-and-seeded-in-the-database.md):
  the claim orders by `started_at, queue_number` (insertion order), not `started_at, id`

## Context

`POST /api/games` used to play the whole Game inside the request. A real Game is dozens of Turns, each
one or more model calls that can wait minutes on a rate limit (ADR-0015), so the request outlives every
proxy timeout, and a browser tab closing or a revision restart loses the Game. The Container Apps
Job (#35) that will eventually run Games on their own is a later ticket; the first real Game (#69) needs
something that works now.

## Decision

1. **The database is the queue.** `POST /api/games` records the Game with status `queued` and returns
   `201`. No broker, no new table: `games.status` already is a plain string.
2. **`GameRepository.claim_next_queued` is the only way a Game starts.** It is one transaction:
   `SELECT … WHERE status = 'queued' ORDER BY started_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`, then
   `status = 'running'`. Concurrent claimers skip each other's locked row, so a Game is played by
   exactly one worker however many exist (this process, a second replica, a future Job).
3. **A `GameWorker` in the application layer plays them**, one at a time, with `run_once()` and
   `run_forever()` and an injectable sleep. It depends only on ports. Today the FastAPI lifespan runs
   `run_forever()` as a task; moving to a Container Apps Job means calling the same class from a
   different entry point.
4. **Shutdown cancels the task and leaves the Game alone.** A Game interrupted this way stays `running`;
   the stale-Game sweep (#68) at the next start is what resolves it. The worker never marks a Game
   aborted on cancellation, because it cannot tell a deliberate stop from a revision that is merely
   draining.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| `asyncio.create_task` per request, no queue | Games would run in parallel and unbounded (rate limits, cost); nothing to resume or inspect; a Game exists only in memory until it starts. |
| Message broker (Service Bus, Redis) | A second piece of infrastructure and a second source of truth for a single-researcher thesis tool; the claim query gives the same at-most-once hand-out. |
| Start with the Container Apps Job | Out of scope for #66 and needs portal work first (ADR-0011); the seam in decision 3 keeps the move cheap. |
| Poll with `UPDATE … WHERE id = (SELECT … LIMIT 1) RETURNING` | Equivalent; `FOR UPDATE SKIP LOCKED` reads more plainly and returns the Agents in the same transaction. |

## Consequences

- A request that is accepted can still never be played (no Model client, process dies): the Game sits
  `queued` or `running`. Visible in the API; the sweep (#68) handles the `running` case.
- While a Game is `queued`, `started_at` is the time it was queued; the claim overwrites it with the
  time play began. The queue time is not kept (no column, no migration); add `queued_at` if wait time
  ever matters for the thesis.
- One worker means one Game at a time per API replica. The API's event loop is shared with the worker,
  and repository calls are still synchronous SQLAlchemy (ADR-0015); a long query would stall both.
  Acceptable at this scale; revisit if a Game's Turns ever overlap with heavy reads.
- Scaling out is adding workers, not changing the queue.
