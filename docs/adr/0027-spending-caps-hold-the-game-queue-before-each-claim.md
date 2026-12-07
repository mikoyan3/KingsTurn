# 0027. Spending caps hold the Game queue before each claim

- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue / PR:** #27

## Context

The project runs on a $100 Azure for Students credit. Research design §9 asks for a Spending cap per
Experiment and a global cap on model-token spend ($60), checked before each Game starts, with an
estimate shown before an Experiment is started. Since a Game's cost is known only once it has been
played, the check needs an estimate. That estimate has to be high enough that the worst overshoot
stays at one Game. Four questions were open:

- **What does a refused Game do to the Games behind it?** The queue is strictly ordered (ADR-0026).
- **What does a Game cost before its Agents have played?** No measured cost exists yet.
- **What if a Model has no price?** The spend of its calls is recorded as unknown, not as zero.
- **Where does an Experiment's cap come from?** Experiments are seeded; there is no create endpoint.

## Decision

1. **Check before each claim, never during a Game.** Before `GameWorker.run_once` claims a Game, it
   asks `SpendingGuard` (`application/spending_guard.py`) whether the next queued Game may start: the
   spend so far plus that Game's estimate must stay within the Experiment's cap and the global cap
   (`domain/spending.py: check_spending_caps`). A running Game is never cut off.
2. **A refused Game holds the whole queue.** Nothing starts until a cap changes or the Game is removed,
   so Games are still played in the order they were queued. `GET /api/queue` serves the reason as
   `held_reason`, and the app's status line shows it. The worker logs each new reason once.
3. **The estimate is deliberately high** (`estimate_game_cost`, assumptions v1 in
   `docs/thesis/experiments.md`). An Agent that has played is estimated from its measured mean cost per
   fully priced Turn × 1.5. One that has not is estimated from a typical Turn: 3 model calls, each
   6,000 input tokens plus the Harness's `max_output_tokens`, priced with the current Price table.
   Both use 60 Turns per side.
4. **A Game that cannot be estimated does not start.** If a Model has no price in the Price table, the
   caps cannot see its spend, so the queue is held with that reason. Tests that must play an unpriced
   Model turn the check off (`AppDependencies.spending_caps=False`); production never does.
5. **The worker claims only after a check that saw a Game.** If the guard finds the queue empty, the
   worker claims nothing on that poll. Otherwise a Game queued between the check and the claim would be
   claimed unchecked (this race was found by a test, see the journal). A Game queued after a check is
   queued behind the Game checked, so the claim always takes a checked Game while there is one worker
   (ADR-0019).
6. **An Experiment's cap is stored with it**: `experiments.spending_cap_usd`, default $10 (migration
   `0012`, expand-only). The global cap is a setting, `KINGSTURN_GLOBAL_SPENDING_CAP_USD`, default $60.
7. **The estimate is an endpoint**: `POST /api/experiments/{id}/game-pairs/estimate` takes the queueing
   body, plans the same Games (`plan_game_pairs`) and returns their estimate next to the spend and both
   caps, without queueing anything.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Skip an over-cap Game and play the Games of other Experiments behind it | Breaks the queue order of ADR-0026, and the skipped Games would later be played out of pair order. |
| Estimate from the Turn budget's worst case (`max_model_calls` per Turn) | About $5–10 per Game side for gpt-4.1-mini: a $10 cap would refuse almost every first Game. |
| Estimate only from measured costs, refusing Agents that have not played | Every new Agent would need a manual override before its first Game. |
| Count an unpriced Model as free | Its real spend would not count toward any cap. That is the overspend the caps exist to prevent. |
| Check the caps inside the claim's transaction | Moves pricing logic into the SQL adapter. With one worker, checking first and then claiming is enough. |
| Stop a Game once it passes a cap | Leaves a half-played Game that cannot be scored. Research design §9 bounds the overshoot at one Game. |

## Consequences

- No Game starts that could take the spend past a cap, by its estimate. The real overshoot is at most
  the one Game that was running.
- The typical-Turn assumption is far above the one measured Game ($0.000162 per Turn against about
  $0.046 assumed for gpt-4.1-mini). A new Agent's first Game needs about $4.50 of headroom under its
  Experiment's cap; after that, measured costs take over.
- Changing a cap needs a database update until an endpoint exists (a later issue). Raising it releases
  the queue at the next poll.
- With several workers (#35), another worker could claim the checked Game first. The claim would then
  need the Game's id, or the check would need to move inside the claim. Revisit then.
