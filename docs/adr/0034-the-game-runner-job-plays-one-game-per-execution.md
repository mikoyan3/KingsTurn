# 0034. In Azure a Container Apps Job plays the queued Games, one Game per execution

- **Status:** Accepted
- **Date:** 2026-12-09
- **Issue / PR:** #35
- **Amends:** [ADR-0019](0019-games-are-played-by-an-in-process-worker-behind-a-queue.md) (who hosts the
  worker, and how many there may be), [ADR-0013](0013-entra-built-in-sign-in-single-researcher.md) (one
  path stays open without sign-in)

## Context

ADR-0019 let the API process play queued Games "until the Container Apps Job exists". That cannot work
in Azure: the API scales to zero a few minutes after the last request, and takes the Game it is playing
with it. The Game worker was written so another process can host it. Five questions were open:

- **What starts the job?** Nothing should run, or cost anything, while no Game waits.
- **How many Games does one execution play?** A Game can take from minutes to hours.
- **What keeps it to one worker?** The stale-Game sweep (#68) and the Spending caps (ADR-0027) are only
  correct with one. A second process makes two possible: by hand, or while a release overlaps.
- **What happens to a Game whose runner died?** Nothing starts a worker if no other Game is queued, so
  the Game would show as running for good.
- **How does a release change the job's image?** KEDA, which Container Apps uses for event-driven jobs,
  ends the running execution by default when the job changes. Azure does not document whether it
  keeps that default.

## Decision

1. **The Game runner job** (`caj-kingsturn-runner`) is an event-driven Container Apps Job on the API image.
   It runs `python -m kingsturn.runner`. The API in Azure sets `KINGSTURN_GAME_WORKER_ENABLED=false`.
   Locally the API still hosts the worker, so development needs no extra process.
2. **The database says when a runner is wanted.** The job's PostgreSQL scaler reads the view
   `game_runner_demand` (migration `0015`). It answers 1 when a Game is queued and the queue is not
   stopped or paused, **and while any Game is running**. With at most one execution, a running Game
   leads to a start only if its runner is gone; that start sweeps it.
3. **One Game per execution:** sweep, claim one Game, play it, have the Referee evaluate it, exit.
4. **A worker acts only while it holds the worker lock**, a PostgreSQL session advisory lock. It sweeps
   each time it gets the lock. This holds for every host, the local API included. PostgreSQL frees the
   lock when the holder's connection ends, so a killed runner blocks nobody.
5. **A queue held by a Spending cap pauses the job for 10 minutes** (`queue_control.runner_paused_until`).
   Otherwise an execution would start at every poll only to find the same cap. *Resume* ends the pause.
6. **CD changes the job's image between two Games.** It waits up to 45 minutes for the running execution
   to end, as the last step of a release. If none ends, the step fails and the old runner stays, which is
   safe on an expand-only schema (ADR-0018).
7. **`/api/health/database` stays open without sign-in.** CD polls it after each release. It says only
   whether the database answers and whether its schema is current. The exclusion is that exact path, and
   CD checks that paths built on it, and everything else, are refused.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Keep the API at one replica at all times | Pays for an idle container day and night, and every release would still interrupt the Game being played. |
| The API starts the job through Azure's management API when a Game is queued | The API would need rights on the job, whoever may start a job can read its secrets, and a failed start would leave Games waiting with nothing to retry it. |
| A job on a timer | Starts a container at every tick of an empty queue. |
| One execution plays until the queue is empty | The timeout would have to cover a whole Experiment, a release would find no gap to change the image in, and a crash late in the batch looks the same as one in the first Game. The price of one Game each is about a minute between Games. |
| The query written in the job's settings | Not versioned, not tested, and changed by hand in the portal whenever the rule changes. |
| An owner id and heartbeat on each running Game (suggested in ADR-0016's sweep) | Needs a timeout to tune and a writer during long model calls. The lock gives the same guarantee and frees itself. |
| A second Key Vault secret for the scaler, which refuses `postgresql+psycopg://` | Two copies of one password drift apart. KingsTurn now accepts the plain `postgresql://` form too, so one secret serves both. |
| CD signs in to poll the health check | A service principal, an app role and a token for a yes/no answer that reveals nothing. |

## Consequences

- Games in Azure survive API restarts and scale-to-zero, and cost compute only while they are played.
- A queued Game starts within about a minute (the scaler's 30-second poll plus the container's start).
- After a cap is raised in the database, the queue can take 10 minutes to move unless it is resumed.
- A misconfigured runner fails at once and is started again at every poll. Its execution history shows
  it. "Stop after current Game" ends the repeats, unless a Game is still marked running: then the job's
  scale rule has to be removed until the runner is fixed.
- Two workers at once are no longer possible, so playing Games in parallel would need this decision
  revisited together with ADR-0027's check-then-claim.
- `games.status` and `queue_control` are now read by a view. A migration that changes the type of those
  columns must drop and recreate it.
