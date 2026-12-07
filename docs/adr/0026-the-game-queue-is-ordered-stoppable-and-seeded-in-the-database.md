# 0026. Keep the Game queue's order, stop control and seeds in the database

- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue / PR:** #26

## Context

Games are scheduled as Game pairs from an Experiment's Opening suite and played one at a time, oldest
first (research design §8, product design §3). Three things were missing from the queue of ADR-0019:

- **Order inside a batch.** Queueing two Game pairs records four Games in one request, all with the
  same queue time. The claim ordered ties by the Game's random UUID, so a pair's two Games could be
  played out of order, and pairs could interleave.
- **"Stop after current Game".** The researcher needs to stop the queue without losing what waits in
  it. The worker runs in the API process today and may run in a Container Apps Job later (#35).
- **Seeds.** A seed is "sent where the API accepts one and always recorded". The Foundry endpoint is
  documented to accept `seed` for Azure OpenAI Models. For the other Models it is not documented, and an
  unknown parameter could make the Provider reject every call, which aborts the Game (ADR-0016).

## Decision

1. **Queue order is insertion order.** `games.queue_number` is an identity column numbered by the
   database. The claim orders by `started_at` (the queue time) and then `queue_number`. A batch is
   queued in one transaction (`GameRepository.queue_games`), one row after another, so it is claimed in
   exactly the order it was scheduled.
2. **The stop control is a stored flag.** `queue_control` has at most one row, with
   `stop_requested`. `GameWorker.run_once` reads it before each claim and claims nothing while it is
   set. The Game being played is never interrupted. `POST /api/queue/stop-after-current` sets the flag
   and `POST /api/queue/resume` clears it. Both sit behind a `GameQueue` port.
3. **A seed is drawn per Game when it is queued and stored on the Game** (`games.seed`). The Game
   carries it to every model call of its Turns. The Foundry adapter puts it on the wire only for
   deployments in `SEED_ACCEPTED_BY`, which today is `gpt-4.1-mini`. The raw request shows whether it
   was sent.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Give each Game of a batch a slightly later queue time | Order would rest on clock arithmetic in the HTTP layer, and the stored queue time would no longer be the real one. |
| Hold the stop flag in the worker's memory | Lost on restart. It would not reach a worker in another process (#35, the reason for ADR-0024). |
| Stop by cancelling the worker task | Leaves the Game being played `running`, and the sweep would abort it (ADR-0019), which is the opposite of "after current". |
| Send the seed to every Model | One Provider that refuses the parameter would abort every Game it plays. Not sending a seed costs only reproducibility, which Azure does not guarantee anyway. |
| One seed per Experiment | The two Games of a pair would be sampled identically at every position they share, which removes the variety the pairs are for. |

## Consequences

- A batch of Game pairs plays in the order returned by `POST /api/experiments/{id}/game-pairs`, after
  every Game queued before it.
- The stop request survives restarts and holds for any number of workers. One more read per claim.
- Seeds are recorded for every Game queued from now on, and are `null` for older Games. Most Models get
  no seed until a check against the real deployment (`kingsturn.adapters.providers.check`) shows they
  accept it. Adding one is a one-line change, recorded in `docs/thesis/experiments.md`.
- Migration `0011` is expand-only (ADR-0018): the previous release keeps queueing Games, which the
  database numbers, and its Games have no seed.
