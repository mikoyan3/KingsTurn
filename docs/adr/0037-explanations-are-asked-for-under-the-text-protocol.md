# 0037. Explanations are asked for under the `text` Tool-call protocol

- **Status:** Accepted, not built yet (#222)
- **Date:** 2026-12-12
- **Relates to:** [ADR-0007](0007-tool-call-protocol-is-a-harness-setting.md) (the two Tool-call protocols), research design §24
  and §29.

## Context

Research design §24 adds one fixed sentence to the system prompt of a new Harness version, so that a Model
writes an Explanation beside its Move. The Explanation trial (#211, `docs/thesis/experiments.md`) tried it on
every Lineup Model with real Turns. Under `native` tool calling no Model wrote a word beside its tool call
with the planned sentence (0 of 80 Moves), and only gpt-4.1-mini answered a forceful wording, with fake
tool-call fragments in its text. Under `text`, the same sentence got an Explanation for 94 of 95 Moves across
all three Models.

## Decision

- A Harness version that asks for an Explanation uses the `text` Tool-call protocol.
- The request is Explanation sentence version 1, `With each move, write one or two sentences explaining why
  you chose it.`, on its own line after the system prompt, the same for every Model.
- Such a version is compared with a `text` version without the sentence, not with a `native` one, so that one
  Experiment changes one thing.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Stay `native` with a forceful sentence | Only gpt-4.1-mini explains, and its text carries fake tool calls. |
| An `explanation` argument on `submit_move` | It changes a Tool, which the spec (#207) keeps unchanged. |
| The request in the Turn message | As effective, but it rewrites the Turn message template instead of adding one switchable sentence. |
| `native` for gpt-oss, `text` for the others | The protocol would differ between the Models of one Experiment. |

## Consequences

- Comparing an Explanation Agent with the existing `native` baseline mixes two changes; the `text` baseline
  is needed for a clean comparison.
- gpt-oss sometimes falls back to its own tool-call format under `text` and can forfeit the Turn at the
  model-call limit (5 Forfeits in 48 `calculate` Turns of the trial). Whether `text` versions use a reminder
  that shows the block is open (`experiments.md`, run 5).
- Under `text` Llama can use every Tool set; under `native` Foundry allows it only one Tool.
- The sentence and its version are part of the Harness version's configuration and are recorded in the
  experiment log; a new wording is a new sentence version.
