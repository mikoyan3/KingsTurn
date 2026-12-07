# 0007. The tool-call protocol is a Harness setting: native or text

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

The owner's Azure for Students subscription has usable quota only for a few tool-calling models, all
from OpenAI (gpt-4.1-mini, o4-mini, gpt-oss-120b). DeepSeek, Grok and Mistral-Large have zero quota in
every allowed region checked, and Marketplace-only partner models (mistral-small, Ministral) cannot be
bought on a student subscription. Phi-4 (Microsoft) and Llama-3.3-70B (Meta) have quota but Foundry
does not expose native tool calling for them. Without another route, the comparison across model
families collapses to one vendor.

## Decision

Every Harness version sets a **tool-call protocol**:

- `native`: the Provider's built-in function calling.
- `text`: tools are described in the prompt; the Model writes one structured tool-call block per
  response; the loop parses it strictly, runs the tool and returns the result.

Rules that keep results comparable:

- In an Experiment that compares Models, every Agent uses the same protocol.
- The `text` parser is strict and part of the Harness version. Raw model output is always stored so it
  can be re-parsed later.
- In `text` mode a response ends at the end of the first tool-call block; any text after it is cut off
  and logged, so a Model cannot invent tool results.
- Submitting the move is itself a tool (`submit_move`) in both protocols. `tool_choice` forcing is not
  used in comparison Experiments.
- **Malformed tool calls** are counted separately from Illegal move attempts.
- **Gate:** a Model joins Experiments on the `text` protocol only after a check on a fixed set of
  positions shows a malformed-call rate below a threshold fixed before the check: **10%**. A Model
  that fails is excluded, and the failure is reported as a finding.
- An early Experiment plays gpt-4.1-mini `native` against gpt-4.1-mini `text` to measure the protocol
  effect directly.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Native only | Lineup becomes OpenAI-only; the cross-family research question cannot be answered. |
| Text for every Model | Throws away a real capability of the OpenAI models and makes `native` impossible to study. |
| Lenient parsing (repair malformed JSON) | A hidden researcher choice that quietly helps weaker Models. |

## Amendment (2026-12-07, #24): a reply without a block

The `text` protocol was built in #24 (block format and parser version 1 in
`docs/thesis/experiments.md`). A reply with no tool-call block, or with a block cut off at the
output-token limit, is **not** a Malformed tool call: it is a wasted model call answered with the
Harness version's reminder, exactly as a `native` reply without a tool call is. The issue had listed
"no tool call" among the malformations; the owner chose parity instead, so that the
gpt-4.1-mini `native` vs `text` Experiment measures the protocol and not a stricter rule on one side.
Malformed tool calls under `text` are only the blocks that are unparseable, name an unknown Tool or
carry bad arguments.

## Consequences

- One exception to the no-leniency principle is recorded in
  [ADR-0020](0020-accepted-notation-mismatches-are-recorded.md): a SAN move whose redundant signs are
  wrong is accepted and flagged.
- Text-protocol results support the claim "how well Model X plays as a tool-using agent under protocol P",
  not claims about a Model's native agentic ability. The thesis must state this.
- The agent loop has to support both protocols, which favours our own loop over frameworks built
  around native function calling (to be decided separately).
- Phi-4's 16K context and the 20K tokens/min quota of Phi-4 and Llama limit how much history a Turn can
  carry and make their Games slow.
