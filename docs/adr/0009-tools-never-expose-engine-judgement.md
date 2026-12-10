# 0009. Tools never expose engine judgement; Tool sets are versioned layers

- **Status:** Accepted
- **Date:** 2026-12-03
- **Amended by:** [ADR-0036](0036-tools-are-chosen-one-by-one.md): Tools are chosen one by one, with the Tool
  sets as presets

## Context

Tools are how an Agent gathers information during a Turn. A Tool that returns a best move or an
evaluation would let the Agent copy the engine, and the experiment would measure Stockfish instead of
the Model. Tool availability is also one of the main things RQ2 varies.

## Decision

- **Giveaway rule:** a Tool's output must be computable from the rules of chess and the current Game
  alone. Nothing derived from engine search or evaluation, and nothing from game databases with results
  or win rates.
- One exception, kept separate and explicit: `lookup_opening` may return names and moves from a fixed,
  published opening book. It is a partial giveaway in the opening phase and lives in its own layer.
- Tools come in layers. Core: `submit_move`. Observe: `get_board`, `get_legal_moves`,
  `get_move_history`, `get_game_state`. Calculate: `try_move`, `get_square_info`. Memory: `write_note`.
  Knowledge: `lookup_opening`.
- A **Tool set** is a named, versioned bundle of these layers (`bare`, `observe`, `calculate`, each
  optionally `+memory`, `+book`). Every Harness version names exactly one Tool set.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Engine tools as an "upper bound" control | Measures how well a Model relays engine output, which is not a research question here. |
| Free-form per-harness tool lists | Comparisons between harnesses become hard to interpret; layers give an ordered ladder. |
| Opening book inside the Observe layer | Hides a partial giveaway inside a layer that is supposed to be judgement-free. |

## Consequences

- Stockfish is used only offline, by the referee, never during a Turn.
- New Tools must be classified into a layer and checked against the giveaway rule before use.
