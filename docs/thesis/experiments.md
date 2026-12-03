# Experiment log

Every change that can affect experimental results is recorded here, so any result in the thesis can be
traced to the exact configuration that produced it.

Record: harness changes (system prompts, tool sets, retry policy, move format), model/deployment
changes, metric definitions, engine settings (Stockfish version, depth/time), and every Run whose
results may be cited.

## Model lineup and Tiers

Decided 2026-12-03. A **Tier** is defined by reasoning mode (objective: the API reports reasoning tokens),
within the cost-efficient Models of each family that the Azure for Students subscription can use.
Cost and size still differ inside a Tier (about 10× in price), so results are reported as move quality
**against cost per move**, not as a claim that Tier members are equal.

| Tier | Model | Family | Tool-call protocol | Quota (k tokens/min, francecentral) | Params (public) | ≈ $/1M in / out (UNVERIFIED) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 (non-reasoning) | gpt-4.1-mini | OpenAI | native (or text) | 200 | undisclosed | 0.40 / 1.60 |
| 1 | Phi-4 | Microsoft | text, gated (<10% malformed) | 20 | 14B | 0.13 / 0.50 |
| 1 | Llama-3.3-70B-Instruct | Meta | text, gated (<10% malformed) | 20 | 70B | 0.71 / 0.71 |
| 2 (reasoning) | o4-mini | OpenAI | native (or text) | 100 | undisclosed | 1.10 / 4.40 |
| 2 | gpt-oss-120b | OpenAI (open-weight) | native (or text) | 5000 | 117B / 5.1B active | 0.15 / 0.60 |
| 2 | Phi-4-reasoning | Microsoft | text, gated (<10% malformed) | 20 | 14B | 0.13 / 0.50 |

Excluded, with reason (checked 2026-12-03 for francecentral, italynorth and polandcentral):
DeepSeek, Grok, Kimi and Mistral-Large have 0 quota; mistral-small-2503 and Ministral-3B are Marketplace
offers that student subscriptions cannot buy; Claude on Foundry is not available to student
subscriptions; gpt-4.1-nano, gpt-4o-mini, gpt-5-mini and o3-mini have 0 quota.
Prices must be verified on the Azure pricing page before any cost result is cited.

## Tool sets

Rule (ADR-0009): a Tool's output must be computable from the rules of chess and the current Game alone.

| Layer | Tools |
| --- | --- |
| Core | `submit_move(move)` |
| Observe | `get_board()`, `get_legal_moves(square?)`, `get_move_history()`, `get_game_state()` |
| Calculate | `try_move(move)`, `get_square_info(square)` |
| Memory | `write_note(text)` |
| Knowledge | `lookup_opening()` (fixed published opening book; partial giveaway in the opening) |

| Tool set | Version | Layers | Since |
| --- | --- | --- | --- |
| `bare` | 1 | Core | 2026-12-03 (design) |
| `observe` | 1 | Core + Observe | 2026-12-03 (design) |
| `calculate` | 1 | Core + Observe + Calculate | 2026-12-03 (design) |
| `+memory` | 1 | adds Memory to any set | 2026-12-03 (design) |
| `+book` | 1 | adds Knowledge to any set | 2026-12-03 (design) |

## Turn budget defaults

See ADR-0010. Each Harness version records its own values; these are the defaults.

| Limit | Default | On exceeding |
| --- | --- | --- |
| Model calls per Turn | 15 | Forfeit (Game lost) |
| Output tokens per model call | 8K non-reasoning / 16K reasoning | Call ends without an action (counts as a call) |
| Illegal move attempts per Turn | 3 | Forfeit |
| Malformed tool calls per Turn | 3 | Forfeit |
| Note length | 500 characters | Truncated and flagged |
| Wall-clock time | none | — (latency is recorded) |

## Sampling and scheduling defaults

| Setting | Default | Note |
| --- | --- | --- |
| Temperature | 1.0 for every Model | Only value all Models accept (o4-mini is fixed at 1). Harness setting. |
| Reasoning effort | `medium` where settable (o4-mini, gpt-oss-120b) | Phi-4-reasoning has no control. |
| Seed | Sent where the API accepts one; always recorded | Azure does not guarantee determinism. |
| Starting positions | One versioned Opening suite per Experiment | Concrete suite chosen at implementation; must be published. |
| Colours | Game pairs, colours swapped | Never chosen by hand. |

## Cost and spending caps

Azure for Students credit: $100, expires 2027-11-30.

| Guard | Default |
| --- | --- |
| Cost per Turn | Recorded from token counts × Price table version |
| Spending cap per Experiment | Set at creation; estimate shown before start; checked before each Game |
| Global spending cap (model tokens) | $60 (proposed) |
| Tests / CI | Fake model, zero tokens |
| Development | gpt-oss-120b (cheap, 5000K tokens/min quota) |
| Azure budget alerts | 50 / 75 / 90 % of credit (owner creates in portal) |

First estimate (2026-12-03, ±2–3×, unverified prices): about $0.10–0.51 per Agent per Game for
Tier 1 Models and Tier 2 open-weight Models; about $2.16 for o4-mini. Re-estimate from measured cost
per Turn after the first working slice.

## Harness versions

| Harness id | Version | Date | Change | PR |
| --- | --- | --- | --- | --- |
| _none yet_ | | | | |

## Metric definitions

Version 1, decided 2026-12-03. **Winning chances** W ∈ [−1, 1] from an Evaluation in centipawns:
W = 2 / (1 + exp(−0.00368208 · cp)) − 1 (Lichess). Mate scores map to W = ±1. Δ = the mover's loss in W
between the position before the move and after it.

| Metric | Definition | Origin | Since |
| --- | --- | --- | --- |
| Blunder | Δ ≥ 0.30 | Lichess | v1 |
| Mistake | 0.20 ≤ Δ < 0.30 | Lichess | v1 |
| Inaccuracy | 0.10 ≤ Δ < 0.20 | Lichess | v1 |
| Good move | Δ < 0.10 | KingsTurn | v1 |
| Best move | The Referee's top move (MultiPV 1) | KingsTurn | v1 |
| Great move | A Best move where every other legal move loses ≥ 0.20 W (an only move, from MultiPV 2) | KingsTurn | v1 |
| Accuracy | Lichess per-move accuracy formula, averaged per Game | Lichess | v1 |
| Average centipawn loss | Mean centipawn loss per move, capped at 1000 per move | common | v1 |
| Rating | Bradley–Terry fitted per Experiment (draw = half a win, Forfeit = loss), Elo scale, Experiment mean = 1500, 95% bootstrap CI over Game pairs; provisional below 10 Games | standard | v1 |
| Illegal move attempts | Count per Turn and per Game | KingsTurn | v1 |
| Malformed tool calls | Count per Turn and per Game | KingsTurn | v1 |

## Referee settings

| Setting | Value |
| --- | --- |
| Engine | Stockfish, version pinned at implementation and recorded with every Evaluation |
| Threads | 1 |
| Search limit | Fixed node count (proposed 1,000,000 per position); no time limit |
| Hash | Fixed (set at implementation, recorded) |
| MultiPV | 2 |
| When | After the Game, offline; can be re-run without replaying Games |

## Experiments cited in the thesis

| Experiment | Date | Agents | Referee settings | Purpose | Result summary |
| --- | --- | --- | --- | --- | --- |
| _none yet_ | | | | | |
