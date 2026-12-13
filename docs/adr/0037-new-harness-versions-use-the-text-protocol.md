# 0037. New Harness versions use the `text` Tool-call protocol

- **Status:** Accepted; the Explanation setting built on 2026-12-12 (#222, research design §32)
- **Date:** 2026-12-12
- **Relates to:** [ADR-0007](0007-tool-call-protocol-is-a-harness-setting.md) (the two Tool-call
  protocols, its gate and its rule of one protocol per Experiment); research design §24, §29, §30, §31.

## Context

Research design §24 adds one fixed sentence to the system prompt of a new Harness version, so that a Model
writes an Explanation beside its Move. The Explanation trial (#211, `docs/thesis/experiments.md`) tried it on
every Lineup Model with real Turns. Under `native` tool calling no Model wrote a word beside its tool call
with the planned sentence (0 of 80 Moves), and only gpt-4.1-mini answered a forceful wording, with fake
tool-call fragments in its text. Under `text`, the same sentence got an Explanation for 94 of 95 Moves across
all three Models.

The trial also found that Foundry refuses more than one native Tool for Llama-3.3-70B (HTTP 400), so under
`native` it cannot climb the Tool ladder of spec #207. Under `text` it can. On the trial's data all three
Models pass ADR-0007's `text` gate (malformed blocks: 1.7%, 0.7%, 0%; threshold 10%).

## Decision

- **Every new Harness version uses the `text` Tool-call protocol, for all three Lineup Models.** The seeded
  `native` versions and their Games are unchanged.
- **The Explanation** is asked for with Explanation sentence version 1, `With each move, write one or two
  sentences explaining why you chose it.`, on its own line after the system prompt, the same for every
  Model. A version that asks for it is compared with a `text` version without it.
- **A `text` version's no-tool-call reminder shows the tool call block** (wording in research design §31),
  because gpt-oss otherwise loops on its own tool-call format until the model-call limit forfeits the Turn.
- **Llama's one-Tool limit under `native` is shown on the Models screen,** not checked when an Experiment is
  created.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Stay `native` with a forceful sentence | Only gpt-4.1-mini explains, and its text carries fake tool calls. |
| `text` only for Explanation versions | Tool-ladder and Explanation Agents would play on different protocols; Llama could not climb the ladder. |
| An `explanation` argument on `submit_move` | It changes a Tool, which the spec (#207) keeps unchanged. |
| The request in the Turn message | As effective, but it rewrites the Turn message template instead of adding one switchable sentence. |
| `native` for gpt-oss, `text` for the others | The protocol would differ between the Models of one Experiment (ADR-0007). |
| A parser that also reads gpt-oss's own format | Lenient parsing is a hidden choice that helps one Model (ADR-0007). |

## Consequences

- New results do not compare directly with v1's `native` baseline; a `text` baseline version is the
  reference, and ADR-0007's gpt-4.1-mini `native` vs `text` Experiment measures the protocol itself.
- gpt-oss wastes model calls under `text` (187 of its 329 trial calls held no block); the block reminder
  brought every slip in the trial back without a Forfeit, but samples are small.
- The Explanation sentence and the reminder are part of a Harness version's configuration and are recorded in
  the experiment log; a new wording is a new version of either.
- `native` stays available for a deliberate protocol comparison; choosing it for Llama with more than one
  Tool makes every Turn abort.
