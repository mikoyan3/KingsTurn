# 0006. Group Games into Experiments; Harness versions are immutable

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

The thesis compares Models under the same Harness, and Harness variations for the same Model. Harnesses
(system prompts, tool sets, settings) will be refined many times during research. Games are started by
hand, not on a schedule. Results from different setups must never mix silently, and every result must be
traceable to the exact prompt and tools that produced it.

## Decision

- An **Experiment** is the unit of analysis: a named group of Games among a chosen set of Agents. All
  results (W/D/L, Move quality metrics, Rating) are computed per Experiment.
- An Experiment may include Agents with **different Harness versions**, so head-to-head Games between
  harnesses (e.g. the same Model with prompt v1 vs prompt v2) are possible.
- A **Harness version** is immutable once a Game has used it. Editing a Harness creates a new version.
  An Agent is a Model × Harness version.
- Games are played only between Agents (no Engine or human opponents). Stockfish is the referee that
  produces Evaluations.
- The earlier glossary term **Run** is dropped: an Experiment plus its Games carries the same information.

## Alternatives considered

| Option | Why not |
| --- | --- |
| One Harness version per Experiment | Simpler analysis, but rules out direct head-to-head Games between harness variants, which the owner wants. |
| Editable harnesses with a change log | Results could no longer be tied to the exact prompt that produced them. |
| Agents vs Stockfish at fixed strengths | Not the research question: the comparison is between AI agents. Can be added later as a new kind of Player. |

## Consequences

- The data model needs Experiment, Harness version and Agent as first-class entities. Games reference
  Agents, which reference a Harness version.
- Rating is relative to the Agent pool of one Experiment. Ratings from different Experiments are not
  directly comparable.
- "Run" still appears in ADR-0003 and `docs/architecture/README.md` (the "Run executor" job). Update the
  architecture doc when the executor is built. ADR-0003 is left as written.
