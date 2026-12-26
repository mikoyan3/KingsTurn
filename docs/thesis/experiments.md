# Experiment log

Every change that can affect experimental results is recorded here, so any result in the thesis can be
traced to the exact configuration that produced it.

Record: harness changes (system prompts, tool sets, retry policy, move format), model/deployment
changes, metric definitions, engine settings (Stockfish version, depth/time), and every Experiment whose
results may be cited.

## Model lineup and Tiers

Decided 2026-12-03. A **Tier** is defined by reasoning mode (objective: the API reports reasoning tokens),
within the cost-efficient Models of each family that the Azure for Students subscription can use.
Cost and size still differ inside a Tier (about 10× in price), so results are reported as move quality
**against cost per move**, not as a claim that Tier members are equal.

| Tier | Model | Family | Tool-call protocol | Quota (k tokens/min, francecentral) | Params (public) | $/1M in / out (Price table v2) | Azure retires it |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 (non-reasoning) | gpt-4.1-mini | OpenAI | native (or text) | 200 | undisclosed | 0.40 / 1.60 | 2027-04-14 |
| 1 | Llama-3.3-70B-Instruct | Meta | native with one Tool only (`bare`); text | 20 | 70B | 0.71 / 0.71 | none announced |
| 2 (reasoning) | gpt-oss-120b | OpenAI (open-weight) | native (or text) | 5000 | 117B / 5.1B active | 0.15 / 0.60 | 2027-09-15 |

**Changes from the 2026-12-03 design (found by the model-access check, #15):**

- **o4-mini removed.** Azure retired it on 2026-11-19, so it can no longer be deployed
  (`ServiceModelDeprecated`). No other OpenAI reasoning Model has quota on the subscription, so Tier 2
  has two families: OpenAI (gpt-oss-120b) and Microsoft (Phi-4-reasoning).
- **Llama-3.3-70B accepts native tool calls on Foundry**, contrary to Microsoft Learn ("Tool calling:
  No"). It can play on `native` like the OpenAI Models.
  **Correction (2026-12-12, Explanation trial #211):** only with **one** Tool. A native request that
  offers Llama two or more function definitions is refused on its first call with HTTP 400
  `UnsupportedToolUse` ("This model does not support more than one tool call at this time."), so every
  Tool set above `bare` aborts the Turn before the Model sees it. The model-access check missed this
  because its probe offers only `submit_move`. Under `text` Llama plays `calculate` and calls its Tools.
- **Phi-4 and Phi-4-reasoning reject native tool calls** (HTTP 400: the server was not started with
  tool-call parsing). They can play only on `text`.
- **Phi-4 and Phi-4-reasoning retire on 2027-01-17.**
- **Microsoft family dropped (researcher's decision, 2026-12-03).** Their retirement date and
  `text`-only tool calling left too little time to run a complete set of Experiments. Their check
  results stay below for the record. Their deployments are idle (pay-per-token, no cost) and retire on
  their own.

## Model-access check

Command: `uv run python -m kingsturn.adapters.providers.check` (in `backend/`, spends real tokens).
Endpoint: `https://aif-kingsturn-pp.services.ai.azure.com/openai/v1/chat/completions` for every Model,
authenticated with Microsoft Entra ID. One adapter serves all five Models.

The check reads the Lineup from `backend/src/kingsturn/domain/lineup.py`, which also records each
Lineup Model's result with the date of the run; the Models screen shows it (#29). A new run that
changes a result updates both that file and this section.

Each Model gets up to four requests, one after another:

1. **Plain reply:** is the deployment reachable? If not, the others are skipped.
2. **Native tool call:** `submit_move` as a function definition, from the start position.
3. **`text` probe (#139, since 2026-12-10):** the first request of a `text` Turn, from the start position.
   It has no function definitions and carries the stop sequence `</tool_call>`. The instructions and the
   stop sequence are the Agent loop's own (`application/text_protocol.py`), and its parser reads the reply.
   The system prompt before the instructions is `You are playing a game of chess.`. It runs even if the
   Model rejected request 2.
4. **Two native Tools (#232, since 2026-12-12):** request 2 again, offering `submit_move` and
   `get_legal_moves` (`List the legal moves in SAN.`, no arguments). Only for a Model whose request 2
   made a tool call. Printed `accepted`, or the Provider's refusal: a Model that refuses it can be
   offered only one Tool under `native` (`max_native_tools` in `domain/lineup.py`, shown on the Models
   screen).

The output limit of each request is 300 tokens, or 4000 for a reasoning Model. No temperature, reasoning
effort or seed is sent. The `text` result is one of:

| Printed | Meaning for a `text` Turn |
| --- | --- |
| `accepted, well-formed block: <call>` | The deployment takes the request and the Model can write the block. |
| `accepted, malformed block: <reason>` | The request is fine; this reply would count as a Malformed tool call. |
| `accepted, no block (finish reason: <reason>)` | The request is fine; this reply would get the reminder. `length` means the check's output limit cut it off, which is far below a Turn's. |
| `rejected (<the Provider's message>)` | Every `text` Turn would be aborted as `request_rejected`. |
| `unreadable reply (<message>)` | The Provider answered HTTP 200 with a body that is not a chat completion. Nothing was refused; read the saved response. |
| `provider unavailable (<message>)` | Nothing learned; run the check again. |
| `no access (<message>)` | KingsTurn's sign-in, role or deployment name is wrong. Fix it and run the check again. |

Run of 2026-12-12 (#232, the first with the two-Tool probe):

| Deployment | Reachable | Native tool call | Two native Tools | `text` protocol | Tokens in / out (reasoning) | ≈ Cost USD |
| --- | --- | --- | --- | --- | --- | --- |
| gpt-4.1-mini | yes | yes: `{"move":"e4"}` | accepted | accepted, well-formed block: `{"move": "e4"}` | 592 / 71 (0) | 0.0004 |
| Llama-3.3-70B-Instruct | yes | yes: `{"move": "e4"}` | **rejected** (HTTP 400 `UnsupportedToolUse`: "This model does not support more than one tool call at this time.") | accepted, well-formed block: `{"move": "e4"}` | 627 / 81 (0) | 0.0005 |
| gpt-oss-120b | yes | yes: `{"move": "e4"}` | accepted | accepted, **no block** (finish reason: stop) | 865 / 245 (149) | 0.0003 |

- **Llama's one-Tool limit is confirmed by the check itself** (found by the Explanation trial, #211);
  `domain/lineup.py` records `max_native_tools=1` for it, and the date of this run as every Model's check
  result (the Models screen shows it).
- **gpt-oss-120b again answered the `text` probe without a block,** as on 2026-12-10. The Explanation
  trial measured how often this happens in Turns and its remedy (research design §31).

Run of 2026-12-10 (#139, the first with the `text` probe):

| Deployment | Reachable | Native tool call | `text` protocol | Tokens in / out (reasoning) | ≈ Cost USD |
| --- | --- | --- | --- | --- | --- |
| gpt-4.1-mini | yes | yes: `{"move":"e4"}` | accepted, well-formed block: `{"move": "e4"}` | 433 / 63 (0) | 0.0003 |
| Llama-3.3-70B-Instruct | yes | yes: `{"move": "e4"}` | accepted, well-formed block: `{"move": "e4"}` | 627 / 87 (0) | 0.0005 |
| gpt-oss-120b | yes | yes: `{"move": "e4"}` | accepted, **no block** (finish reason: stop) | 631 / 176 (105) | 0.0002 |

- **Every deployment accepts the `text` request, `stop` included.** None would abort a Turn as
  `request_rejected` because of it.
- **gpt-4.1-mini and Llama obeyed the stop sequence:** both replies end just before `</tool_call>`.
- **gpt-oss-120b answered with empty content.** Its `reasoning_content` ends with the decision to call
  `submit_move` with e4, but no block follows. The Provider counted 91 output tokens, 52 of them
  reasoning, so some output may not have been returned. The cause is unknown, and this is one reply, not a
  rate. In a Turn, such a reply is a wasted model call. **Test gpt-oss-120b on more positions before it
  plays under `text`.**
- Reachability and native tool calls are as on 2026-12-03, so `domain/lineup.py` is unchanged.

Run of 2026-12-03 (before the `text` probe existed):

| Deployment | Reachable | Native tool call (`submit_move` from the start position) | Tokens in / out (reasoning) | ≈ Cost USD |
| --- | --- | --- | --- | --- |
| gpt-4.1-mini | yes | yes: `{"move":"e4"}` | 156 / 16 (0) | 0.0001 |
| Phi-4 | yes | rejected (HTTP 400) | 14 / 2 (0) | 0.0000 |
| Llama-3.3-70B-Instruct | yes | yes: `{"move": "e4"}` | 329 / 26 (0) | 0.0003 |
| gpt-oss-120b | yes | yes: `{"move": "e4"}` | 291 / 98 (0*) | 0.0001 |
| Phi-4-reasoning | yes | rejected (HTTP 400) | 233 / 1298 (0*) | 0.0007 |

\* Reasoning is reported differently per family:

- **OpenAI Models** report reasoning tokens under `usage.completion_tokens_details`.
- **gpt-oss-120b** reports them at the top level of `usage` (e.g. 20 for a one-word answer), and its
  reasoning text as `reasoning_content`. The table above was printed before the adapter read that
  field. The adapter now reads both locations.
- **Phi-4-reasoning** reports no reasoning tokens. It writes its reasoning into the answer text itself,
  so its final answer has to be found at the end of the content.
- **A hidden system prompt.** For a one-line message, Phi-4-reasoning was billed about 230 input tokens.
  That means the provider adds its own system prompt ("You are Phi, a language model developed by
  Microsoft…"), which KingsTurn cannot see or remove.

**What the Model sees of its own earlier replies (#41).** Within a Turn, each earlier reply is sent back
as an assistant message with its text and tool calls. Its `reasoning_content` (gpt-oss) is stored in the
trace but **not** sent back to the Provider, because the chat-completions endpoint does not take it as
input. A reasoning Model therefore re-reasons from the tool results, not from its earlier thoughts.

Excluded, with reason (checked 2026-12-03 for francecentral, italynorth and polandcentral):
DeepSeek, Grok, Kimi and Mistral-Large have 0 quota; mistral-small-2503 and Ministral-3B are Marketplace
offers that student subscriptions cannot buy; Claude on Foundry is not available to student
subscriptions; gpt-4.1-nano, gpt-4o-mini, gpt-5-mini and o3-mini have 0 quota.
Prices were verified on 2026-12-10 (Price table v2, below).

## Explanation trial (#211)

Does each Lineup Model write text beside its Move when asked (research design §24, §29)? Run by hand on
2026-12-12, after the owner approved the spend ($1 for the first run, then up to $3 for the trial).
Command: `uv run python -m kingsturn.adapters.providers.explanation_trial` (in `backend/`), Price table v2.

**Set-up.** Every Turn is a real Turn of the Agent loop with the in-process Tool server; no Game is stored.
System prompt and Turn message are those of `native-bare-v2`; temperature 1.0, no seed, Turn budget of
`native-bare-v2`. Tool sets `bare` and `calculate` (version 1). Four fixed positions, all White to move:

| Position | FEN | Opponent's last move |
| --- | --- | --- |
| start | the starting position | none |
| italian | `r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4` | Bc5 |
| mate-in-one | `r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4` (Qxf7#) | Nf6 |
| pawn-endgame | `8/8/8/4k3/8/8/4P3/4K3 w - - 0 50` | Ke5 |

**Variants.** A sentence is added on its own line after the system prompt (`sys-`) or the Turn message
(`turn-`). `text-` variants use the `text` Tool-call protocol v1; the others use `native`.

| Sentence | Exact text |
| --- | --- |
| A | `With each move, write one or two sentences explaining why you chose it.` |
| B | `When you call submit_move, write one or two sentences in the same reply explaining why you chose the move.` |
| C | `In every reply, first write one or two sentences explaining your move, then call submit_move in that same reply. A reply that contains only a tool call is incomplete.` |
| T | `Before you call submit_move, write one or two sentences explaining why you chose it.` |

**Measures.** *Explained*: the model call that submitted the accepted Move had reply text (under `text`,
the words before the block). *Reasoning*: that call had reasoning text. Counts are of Moves, per Model,
over both Tool sets. Raw responses were read by hand to confirm the counts.

**Runs 1–2 (native, sentences A and B; run 2 repeated run 1 to keep the raw responses).** No Model wrote
text beside a native tool call: **0 of 120 Moves** (72 Turns per run; Llama's 12 `calculate` Turns of
each run aborted), 0 of 80 of them under sentence A or B. gpt-4.1-mini returns `content: null`, Llama and
gpt-oss `content: ""`. gpt-oss returned Reasoning with every Move. All Llama `calculate` Turns aborted:
Foundry refuses more than one Tool for it under `native` (lineup, above). Cost $0.032 and $0.035.

**Run 3 (one Turn per position; Moves explained).** Cost $0.118.

| Variant | gpt-4.1-mini | Llama-3.3-70B | gpt-oss-120b |
| --- | --- | --- | --- |
| none | 0 of 7 | 0 of 4 | 0 of 8 |
| sys-A | 0 of 8 | 0 of 4 | 0 of 8 |
| sys-C | 8 of 8, with junk such as `functions.submit_move({move:"e4"})` | 0 of 4 | 0 of 8 |
| turn-T | 4 of 8 (`bare` only) | 0 of 4 | 0 of 8 |
| sys-C+turn-T | 7 of 8 | 3 of 4 | 0 of 8 |
| text-none | 6 of 8 | 8 of 8 | 5 of 8 |
| text-sys-A | 8 of 8 | 8 of 8 | 7 of 8 |
| text-turn-T | 8 of 8 | 8 of 8 | 7 of 8 |

(Llama's native `calculate` Turns aborted, so its native cells have 4 Turns.)

**Run 4 (`text` only, three Turns per position).** Cost $0.197.

| Variant | gpt-4.1-mini | Llama-3.3-70B | gpt-oss-120b |
| --- | --- | --- | --- |
| text-none | 18 of 24, median ~65 chars | 24 of 24, ~145 | 14 of 21, ~25 |
| text-sys-A | **24 of 24**, ~120 | **24 of 24**, ~180 | **23 of 23**, ~100 |
| text-turn-T | 24 of 24, ~145 | 23 of 23, ~250 | 23 of 23, ~120 |

**Side findings.**

- **gpt-oss falls back to its own tool-call format under `text`.** It writes
  `<|start|>assistant<|channel|>commentary to=submit_move …{"move":"e4"}<|call|>` instead of a block, and
  often then empty replies until the model-call limit forfeits the Turn. With `calculate` in runs 3–4 it
  slipped in 7 of 48 Turns (all in run 4), 5 of which ended in a Forfeit, with or without a sentence.
  Forfeits: 0 of 48 Turns with `bare` under `text`; 0 of 88 Turns under `native`.
- **Explanations are often wrong.** Counted in the `text` Explanations of runs 3–4 by a simple word check
  against the board (not a full fact check): gpt-4.1-mini claimed a check that was not one 6 times and a
  mate that was not one once; Llama misread the FEN in its own words ("my knight is already on g3").
  gpt-oss played the mate 7 times without saying so and named its Move in about half of its Explanations.
- **Mate in one** (all `text` Turns of runs 3–4): gpt-oss 19 of 22, gpt-4.1-mini 13 of 24, Llama 0 of 24.
- Under `calculate` the Models rarely called a Tool other than `submit_move` in these positions.

**Run 5 (gpt-oss, `calculate`, sentence A under `text`, six Turns per position).** Does a no-tool-call
reminder that shows the block stop gpt-oss's fallback to its own format? Cost $0.063. Reminder tested:

```text
You did not write a tool call block. Submit your move by writing one, exactly like this:
<tool_call>
{"name": "submit_move", "arguments": {"move": "e4"}}
</tool_call>
with your own move in place of e4.
```

| Reminder | Turns | Moves | Explained | Turns that slipped into its own format | Forfeits | Most model calls in a Turn |
| --- | --- | --- | --- | --- | --- | --- |
| seeded (`You did not call a tool. Submit your move by calling the submit_move tool.`) | 24 | 24 | 24 | 2 | 0 | 4 |
| block reminder (above) | 24 | 24 | 16 | 5 | 0 | 3 |

With the seeded reminder, 5 of 9 slips in runs 3–5 ended in a Forfeit; with the block reminder 0 of 5. After
the block reminder gpt-oss often answers with the bare block, so its Explanation is on the slipped reply
and not on the Move's model call (counted under "text on other calls"). The samples are small.

**Cost per Model and run (USD, Price table v2).** The script prints a cost per table row; the totals:

| Run | gpt-4.1-mini | Llama-3.3-70B | gpt-oss-120b | Total |
| --- | --- | --- | --- | --- |
| 1 | 0.0054 | 0.0084 | 0.0182 | 0.032 |
| 2 | 0.0048 | 0.0080 | 0.0217 | 0.035 |
| 3 | 0.0214 | 0.0360 | 0.0605 | 0.118 |
| 4 | 0.0285 | 0.0590 | 0.1098 | 0.197 |
| 5 | – | – | 0.0628 | 0.063 |
| **All** | **0.060** | **0.111** | **0.273** | **0.445** |

gpt-oss costs the most despite the lowest token prices: its reasoning tokens, and under `text` its slips.
Per Turn under `text` + sentence A in run 4: gpt-4.1-mini ≈ $0.0004, Llama ≈ $0.0009, gpt-oss ≈ $0.0011.

**Result: Explanation sentence version 1** is sentence A, added on its own line after the system prompt,
under the `text` Tool-call protocol (owner's decision, 2026-12-12; research design §29):

```text
With each move, write one or two sentences explaining why you chose it.
```

**Further results (2026-12-12, ADR-0037).**

- **Every new Harness version uses `text`, for all three Models** (owner; research design §30).
- **`text` gate (ADR-0007) on the trial's data,** read again with the real parser (`text_tool_calls.py`):
  blocks and Malformed blocks in all `text` model calls of runs 3–5.

  | Model | Model calls | Blocks | Malformed | Rate | No block |
  | --- | --- | --- | --- | --- | --- |
  | gpt-4.1-mini | 117 | 117 | 2 | 1.7% | 0 |
  | Llama-3.3-70B | 153 | 153 | 1 | 0.7% | 0 |
  | gpt-oss-120b | 329 | 142 | 0 | 0% | 187 |

  All below the 10% threshold, on four positions rather than the gate's planned 20. The Malformed blocks
  were JSON objects without exactly the keys `name` and `arguments`.
- **`text` no-tool-call reminder version 1** is the block reminder of run 5 (research design §31).

## Price table versions

Source of truth: `backend/src/kingsturn/domain/pricing.py`. Each stored model-call cost names the version
that priced it (`model_calls.price_table_version`). A correction is a new version, never an edit of an old one.

### `v2` (2026-12-10, #204) — verified, current

Azure's pay-as-you-go list prices in USD, read on 2026-12-10 from the Azure Retail Prices API
(`https://prices.azure.com/api/retail/prices`, `armRegionName eq 'francecentral'`). All lineup deployments
are `GlobalStandard`, so the `glbl` meters apply; data zone and regional deployments cost about 10–21% more.

| Model | Meters | USD / 1M input tokens | USD / 1M output tokens | Reasoning tokens |
| --- | --- | --- | --- | --- |
| gpt-4.1-mini | `gpt 4.1 mini Inp glbl`, `gpt 4.1 mini Outp glbl` | 0.40 | 1.60 | n/a |
| Llama-3.3-70B-Instruct | `Llama 3.3 70B Inp glbl`, `Llama 3.3 70B Outp glbl` | 0.71 | 0.71 | n/a |
| gpt-oss-120b | `gpt-oss-120B Inp glbl`, `gpt-oss-120B Outp glbl` | 0.15 | 0.60 | part of output: no meter of their own |

**Limit: cached input is priced as full input.** Azure bills gpt-4.1-mini input it has cached at 0.10 instead
of 0.40 (`gpt 4.1 mini cached Inp glbl`). Caching applies by itself to prompts of at least 1,024 tokens that
start the same ([Microsoft Learn](https://learn.microsoft.com/azure/ai-foundry/openai/how-to/prompt-caching)).
Such a call's recorded cost is therefore an upper bound on the bill. The list has no cached-input meter for
Llama-3.3-70B or gpt-oss-120b. The baseline Game (#69) averaged about 260 input tokens per call, well below the
limit; richer Tool sets may pass it. The raw response keeps `cached_tokens`, so the exact cost can be
computed later.

### `v1` (2026-12-04, #67) — unverified, same prices as `v2`

Approximate prices noted during Model selection (2026-12-03). They turned out equal to v2's, so a cost
recorded with v1 may be cited, with v2 as its source and the same limit.

| Model | USD / 1M input tokens | USD / 1M output tokens | Reasoning tokens |
| --- | --- | --- | --- |
| gpt-4.1-mini | 0.40 | 1.60 | part of output, same price |
| Llama-3.3-70B-Instruct | 0.71 | 0.71 | n/a |
| gpt-oss-120b | 0.15 | 0.60 | part of output, same price |

A Model not in the table gets no cost (`null`); a Turn or Game total is `null` if any call it covers has none.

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
| `observe` | 2 | Core + Observe | 2026-12-08 (#147; version 1 from 2026-12-07, #22) |
| `calculate` | 2 | Core + Observe + Calculate | 2026-12-08 (#147; version 1 from 2026-12-07, #22) |
| `+memory` | 1 | adds Memory to any set | 2026-12-07 (built, #23) |
| `+book` | 1 | adds Knowledge to any set | 2026-12-07 (built, #23) |

A Tool set's name is its base set followed by its optional layers, Memory first: `bare`, `bare+memory`,
`observe+book`, `calculate+memory+book`, and so on (twelve names). The layers' Tools come after the base
set's, in that order.

### Tools chosen one by one (2026-12-12, #220, ADR-0036)

A Harness version stores its own list of Tools; the twelve Tool sets above are presets.

- **Any combination with `submit_move` can be played.** Its Tools are always offered in one order:
  `submit_move`, `get_board`, `get_legal_moves`, `get_move_history`, `get_game_state`, `try_move`,
  `get_square_info`, `write_note`, `lookup_opening`. Every preset already had that order.
- **The name.** `tool_set` is the preset's name if the list equals one, else `custom`. To tell two custom
  choices apart, read `tools`.
- **Versions.** A Tool's name, description, arguments and result texts are the same in every choice, so a custom
  choice uses the current version of each Tool: version 2 for `get_game_state` and `try_move`, version 1 for
  the others.
- **Nothing changed for existing versions.** The presets offer the same definitions and give the same result
  texts as the old Tool sets, byte for byte (`backend/tests/test_tool_presets.py`, against a capture made
  before the change). Migration `0016` added the list to the stored versions from their Tool set; no other
  field changed, and no Game did.
- **Comparisons.** Two versions measure the effect of one Tool only if that Tool is the only difference. Put it in
  the Change note. The form lists the differences and warns when there is more than one (#221).
- **Limit under `native`.** Llama-3.3-70B-Instruct accepts no more than one Tool there (see above), so every
  choice beyond `submit_move` needs the `text` protocol for it.

### Tool set version 1: what the Model is offered and told (#22)

A Tool set's version covers the Tool names, descriptions and argument schemas the Model is offered **and**
the exact text each Tool returns. Changing any of them makes a new version. The text of a Malformed tool call is
not part of it, as no Tool ran; its changes are dated under *Turn budget defaults*. The function definitions are
pinned word for word by `backend/tests/test_tool_sets.py` (`CALCULATE_V1`; `observe` v1 is its first five
entries, `bare` v1 is the first) and `test_turn_rules.py` (`bare`). Tools are offered in this order:

| Tool | Description offered | Arguments |
| --- | --- | --- |
| `submit_move` | Submit your chess move in SAN (e.g. Nf3) or UCI (e.g. g1f3). A legal move ends your turn; an illegal one is explained and you may try again. | `move` (required): "The move in SAN or UCI." |
| `get_board` | Show the current board as a diagram, White at the bottom. | none |
| `get_legal_moves` | List the legal moves in SAN. Give a square (e.g. e2) to list only the moves of the piece on it. | `square` (optional, default `""`): "Optional square such as e2; leave empty for all legal moves." |
| `get_move_history` | List the moves played so far in this game, in SAN with move numbers. | none |
| `get_game_state` | Show the side to move, whether it is in check, castling rights, the en passant square, how often this position has occurred, the halfmove clock and material. | none |
| `try_move` | Try a move in SAN or UCI without playing it: shows the resulting position as FEN, whether it gives check or mate, and the opponent's legal replies. Does not end your turn. | `move` (required): "The move in SAN or UCI." |
| `get_square_info` | Show which pieces of each side attack a square (e.g. e4): the attackers and defenders of the piece on it, or who controls it if empty. Pinned pieces and en passant captures are marked. | `square` (required): "The square, e.g. e4." |

Result texts (plain labelled text, decided 2026-12-07; examples are the test positions):

- `get_board`: an 8×8 diagram with rank and file labels on all sides, White at the bottom, then
  `Black to move. Uppercase is White, lowercase is Black, . is empty.`
- `get_legal_moves`: `Legal moves (20): Na3, Nc3, …, h4`; with a square: `Legal moves from e2 (2): e3, e4`,
  or `No legal moves from e4.` SANs are **sorted** (by character code, so piece moves come before pawn
  moves), so the text never depends on move-generation order.
- `get_move_history`: `1. e4 e5 2. Nf3`, or `No moves have been played yet.`
- `get_game_state`: eight lines: `Side to move`, `Move number`, `In check: yes|no`,
  `Castling rights: White O-O and O-O-O; Black none`, `En passant square: d6|none` (only when the capture is
  legal), `Times this position has occurred: 2` (positions compared by EPD, as the repetition rule does),
  `Halfmove clock (50-move rule): 4`, `Material (P=1, N=3, B=3, R=5, Q=9): White 39, Black 38`.
- `try_move`: `After Nf3:`, `FEN: …`, a status line (`Status: Black to move, not in check.` /
  `…, in check.` / `Status: checkmate. Black wins.` / `Status: stalemate. The game is drawn.`, likewise for
  insufficient material, the 75-move rule and fivefold repetition; version 2 replaces the last two, see
  below), then
  `Black's legal replies (20): …` or `White has no legal replies.`
- `get_square_info`: `e5: Black pawn`, `Attacked by White (1): knight f3`,
  `Defended by Black (2): knight c6 (pinned to its king), pawn d6`; an empty square gets
  `Controlled by White …` / `Controlled by Black: none`. A pawn that can legally take the pawn on the square
  en passant is listed as an attacker, marked `(en passant)`. Everything else is geometric: a king is
  listed even where it could not legally capture because the square is covered.

Calls that change nothing and are never counted against the Turn budget: a `try_move` with an illegal move
(`Not a legal move: <reason>`) and a square that is not a square (`Not a square: e9. Give a square such as
e2.`). Both are valid tool calls, not Illegal move attempts: no move was submitted. A call to a Tool outside
the Harness version's Tools is a Malformed tool call, as any unknown tool is.

**Standalone mode.** `python -m kingsturn.adapters.mcp --tool-set calculate --fen "<FEN>" --moves e2e4 …`
serves the same Tools over stdio for one fixed position (the moves give history and repetitions). The
position never changes there: `submit_move` only says whether the move would be accepted.

### Tool set version 2: the Tools announce the draws the Game claims (2026-12-08, #147)

`observe` and `calculate` are version 2. The function definitions (names, descriptions, schemas) are
unchanged; two result texts changed. The `bare` set and the `+memory` and `+book` layers are unchanged.

- **Why.** Version 1 judged "is the game over" with python-chess's `board.outcome()`, which knows only
  the automatic endings (fivefold repetition, the 75-move rule). The Game ends as soon as a draw *can be
  claimed* (`game_outcome`, see *Chess rules*). So a `try_move` into a threefold repetition or to the
  fifty-move point told the Agent "`<side>` to move" in a position where the Game was over (standards
  audit 2026-12, GEN-5). Version 2 uses `game_outcome`, the one rule the Game, the Tools and the
  Referee's search share.
- **`try_move`.** The status line now reads `Status: threefold repetition. The game is drawn.` or
  `Status: the fifty-move rule. The game is drawn.` wherever the Game would end that way. The version 1
  lines for fivefold repetition and the 75-move rule are gone: those positions are claimable earlier,
  so they now read as threefold repetition and the fifty-move rule, the Termination the Game stores.
  Checkmate, stalemate, insufficient material and play-on lines are unchanged, and the `legal replies`
  line is still listed after a claimable draw (the moves exist; the line describes the rules).
- **`get_game_state`.** In a position where the Game is over it adds a ninth line, the same status line
  `try_move` gives (e.g. `Status: the fifty-move rule. The game is drawn.`). Otherwise the eight lines
  are unchanged. In a played Game the Turn never starts in such a position (the Game has already ended),
  so the line shows only in standalone mode or a hand-built position.
- **What "can be claimed" means** (python-chess, unchanged by this version): a threefold repetition or
  fifty-move draw can be claimed when the position has occurred three times or the halfmove clock is 100,
  **or when the side to move has a legal move that would make it so**. A `try_move` can therefore say
  `threefold repetition` for a position that has occurred only twice, when the opponent could repeat it
  a third time.
- Pinned by `backend/tests/test_tool_sets.py` (`try_move` into a threefold repetition, `get_game_state`
  at the fifty-move point); every other version 1 text is pinned unchanged by the same file.
- **Stored Games.** `scripts/find_unannounced_draws.py` replays every stored Game and lists the valid
  `try_move` and `get_game_state` calls whose position the Game ends in while their text did not say so.
  The local development database had no Games on 2026-12-08 (journal, 2026-12-08, #147). Run it against
  any database with version 1 Games before pooling them with version 2 Games.

**Not a new version: the domain-helper refactor (2026-12-08, #168).** The chess facts the Tools report
(material, repetitions, attackers) moved to `domain/board_facts.py`, side names to `domain/sides.py`,
and the Opening book's file reading to `adapters/opening_book.py`. No Tool description, schema or result
text changed: the golden Tool-text tests in `test_tool_sets.py` and `test_memory_and_knowledge_tools.py`
pass unedited, so Tool set version 2 and `+book` version 1 still describe what the Model sees.

### Layers `+memory` and `+book`, version 1 (#23)

Pinned word for word by `backend/tests/test_memory_and_knowledge_tools.py` (`WRITE_NOTE_V1`,
`LOOKUP_OPENING_V1`).

| Tool | Description offered | Arguments |
| --- | --- | --- |
| `write_note` | Leave a note of at most 500 characters for your next turn: it is shown in your next turn message, and only there. A later note in the same turn replaces it. Longer text is cut to its first 500 characters. | `text` (required): "The note." |
| `lookup_opening` | Look up the current position in a fixed, published opening book: the name of the opening and the book moves from here, or that the position is not in the book. | none |

**`+memory` (decided 2026-12-07, research-design §7):**

- `write_note` returns `Note saved (22 characters). It will be shown in your next turn message.`, or, for
  longer text, `Note saved, but cut to its first 500 of 734 characters. It will be shown in your next turn
  message.` It is a valid tool call. The limit is the Harness version's Turn budget `max_note_chars`
  (500 in every version so far; the description says 500, so another limit needs a new layer version).
- The **last** Note written in a Turn counts. It is shown in the same Agent's **next Turn only**: a Note
  that is not written again is gone. The Turn message then ends with a blank line,
  `Your note from your previous turn:` and the Note. Without a Note the Turn message is unchanged.
- Stored on both Turns: `note_written` and `note_truncated` on the Turn that wrote it, `note_received` on
  the Turn that was shown it (migration `0010`). A NUL in a Note is stored as `␀` (ADR-0017); the tool call
  that wrote it carries the flag.

**`+book`: the opening book (ADR-0025).**

| | |
| --- | --- |
| Source | [Lichess chess-openings](https://github.com/lichess-org/chess-openings), CC0-1.0 |
| Version | commit `48a8c0e733facfdc9a3723fe882e51ec28014074` (2026-11-20), files `a.tsv` to `e.tsv` vendored unchanged in `backend/src/kingsturn/adapters/opening_book_data/` (in `domain/` until #168; the files did not change) |
| Size | 3,865 named lines (ECO code, name, moves in SAN) |
| In code | `OPENING_BOOK_VERSION` in `kingsturn/adapters/opening_book.py` (in `domain/opening_book.py` until #168) |

- A position is in the book if it lies on any book line, at its end or on the way there. Positions are
  compared by EPD, so transpositions count. Book moves are the legal moves to another position in the book.
- A line names the position it ends in. A position on the way is named after the last named position of the
  Game so far. The starting position has no name.
- Result texts: `In the opening book: C67 Ruy Lopez: Berlin Defense, l'Hermet Variation.` then
  `Book moves (3): Ba4, Bxc6, dxe5` (sorted as `get_legal_moves` sorts), or
  `Book moves: none, the book ends here.`; without a name
  `In the opening book; no opening is named for this position yet.`; otherwise `Not in the opening book.`
- The book has names and moves only: no results, frequencies or win rates (ADR-0009's one exception).

## Tool-call protocols

| Protocol | Version | Since |
| --- | --- | --- |
| `native` | 1 | 2026-12-04 (Provider function calling) |
| `text` | 1 | 2026-12-07 (built, #24; no seeded Harness version uses it yet) |

A Harness version names its protocol; the version of the protocol is fixed by the code, like a Tool set's.
Any change to the wording, block format or parser rules below makes `text` version 2, a new protocol value.
The text for arguments a Tool refuses is the same under both protocols and is dated under *Turn budget defaults*.

### `text` version 1 (#24, ADR-0007)

**What the Model is sent.** No function definitions. Every model call carries the stop sequence
`</tool_call>`. The system prompt is the Harness version's system prompt, a blank line, then this text
(pinned word for word by `backend/tests/test_text_protocol_turns.py`):

```text
You call tools by writing a tool call block: a JSON object with the tool's name and its arguments, between <tool_call> and </tool_call> tags, like this:
<tool_call>
{"name": "tool_name", "arguments": {"argument_name": "value"}}
</tool_call>
Write at most one tool call block per reply and nothing after it: your reply ends at </tool_call>. You may write text before the block. The tool's result is sent back to you between <tool_result> and </tool_result> tags.

Available tools:

submit_move: <the Tool's description, as in the Tool set version>
Arguments (JSON schema): <the Tool's argument schema as JSON>
```

One paragraph per Tool of the Harness version's Tool set, in the Tool set's order, separated by blank
lines. The descriptions and schemas are those of the Tool set version (above).

**What goes back.** The reply, cut after its first block (the closing tag is added when the Provider
stopped at it), as the assistant message; then the tool result as a user message
`<tool_result>`, newline, the result text, newline, `</tool_result>`. The result texts are the Tool set version's.

**Parser rules** (`backend/src/kingsturn/domain/text_tool_calls.py`, pinned by
`backend/tests/test_text_tool_calls.py`):

| Reply | Classified as | Counted |
| --- | --- | --- |
| No `<tool_call>` | no tool call: the reminder is sent | no (a wasted model call, as under `native`) |
| `<tool_call>` without `</tool_call>`, finish reason `stop` (the stop sequence, or a natural end) | the block runs to the end of the reply | — |
| `<tool_call>` without `</tool_call>`, any other finish reason (`length`, `content_filter`, …) | no tool call: the reminder is sent | no |
| Block is not valid JSON | Malformed: `the tool call block is not valid JSON.` | yes |
| A JSON object in the block names a key twice (anywhere, arguments included) | Malformed: `the tool call block has a duplicate key.` | yes |
| JSON that is not an object with exactly the keys `name` (a string) and `arguments` | Malformed: `the tool call block must be a JSON object with exactly two keys: "name", a string, and "arguments".` | yes |
| `name` not in the Tool set | Malformed: `there is no tool named <name>. Available tools: <names>.` | yes |
| `arguments` not a JSON object | Malformed: `the arguments are not a JSON object.` | yes |
| Arguments the server refuses (e.g. `move` missing) | Malformed: KingsTurn's text for *Refused arguments*, as under `native` (see *Turn budget defaults*) | yes |
| Text after the first `</tool_call>` (incl. a second block) | cut off and logged; kept only in the raw response | — |

A Malformed text is told to the Model with the prefix `Malformed tool call: `, as under `native`. The
tool call is stored with id `text_<model call number>`, the Tool's name (empty unless it names an offered Tool: an
unknown name may be any length and stays in the result text and the arguments),
and as arguments the JSON of the arguments, or for a Malformed block the raw text between the tags.

**Checked 2026-12-10 (#139, "Model-access check" above):** every lineup deployment accepts the `stop`
parameter. gpt-oss-120b wrote no block in its one reply, so test it on more positions before putting it
on `text`. The calibration Experiment uses gpt-4.1-mini only.

## Harness versions and their lineage (#28)

New Harness versions are made in the Harnesses screen with "New version from this": the copy is stored as
a new version and the old one never changes (ADR-0006). Each new version records the version it was made
from and a required Change note, "what changed and why"; the note is the first place a harness change is
explained, and the entry for it here should quote it.

| Version | Made from | Change note |
| --- | --- | --- |
| `native-bare-v1` | (first) | The first Harness version (Slice 1). |
| `native-bare-v2` | `native-bare-v1` | Raised the Illegal move attempt limit from 3 to 5, and the system prompt with it, for the baseline. |

The two seeded notes were written after the fact by migration `0013`, from the seed's own description.

**Built from zero (2026-12-15, #261, research design §33.20).** A version can also be built without a source: it is
the root of a new lineage ("(first)" in the table above) and its Change note says why it is built this way. The form
starts from `GET /api/harness-versions/starting-values` (`starting_values()` in
`backend/src/kingsturn/application/harness_versions.py`); a version made from them records only what was saved, never
that it started there, so a change to these values changes no stored version.

| Field | Starting value |
| --- | --- |
| Name | `new-setup-v1` |
| System prompt | `You are playing a game of chess.` / `On each turn you are told the position. Choose one legal move and submit it.` (two lines) |
| Turn message template | `Position (FEN): {fen}` / `You play {side_to_move}. It is move {move_number}.` / `Your opponent's last move: {opponent_last_move}.` (three lines) |
| No-tool-call reminder | `You did not call a tool. Submit your move with the submit_move tool.` |
| Tools | `bare` (`submit_move`) |
| Tool-call protocol | `text` |
| Temperature | `null` (the provider's default) |
| Reasoning effort | `null` (not sent) |
| Turn budget | the defaults (below) |
| Explanation | none |
A version can be downloaded as JSON (`GET /api/harness-versions/{id}/export`) for the reproducibility
appendix; the file's `format` field is `kingsturn.harness-version/3`, and any change to its shape bumps it. Format 2
(2026-12-12, #220) added `tools`, the list of Tools in the order they are offered. In format 1 the Tools are
those of `tool_set`. Format 3 (2026-12-12, #222) added `explanation_sentence_version`; in formats 1 and 2 it is
`null` (no version asked for an Explanation before it).

### The Explanation sentence (2026-12-12, #222)

A Harness version can ask for an Explanation with every Move (research design §24, §29; ADR-0037). The setting is
`explanation_sentence_version`: `null` (it asks for none, every version made before #222) or the version of the
sentence it adds. The sentence goes on its own line after the system prompt (`"\n"` between them), the same for
every Model, under both Tool-call protocols; under `text` the protocol and the Tools follow it after a blank
line. The preview shows the prompt exactly as a Game sends it. A Move without an Explanation is not an error,
costs no Strike and is not retried.

| Version | Since | Sentence |
| --- | --- | --- |
| 1 | 2026-12-12 (#211 trial, built in #222) | `With each move, write one or two sentences explaining why you chose it.` |

A new wording is a new version of the sentence; a stored version never changes which sentence it uses. The form
chooses `text` when the switch is turned on, and an Experiment that measures the Explanation compares it with a
`text` version without the sentence (research design §29). The sentence lives in `EXPLANATION_SENTENCES`
(`backend/src/kingsturn/domain/harness.py`).
A version is saved only if its preview renders: its Tools must be served, each listed once
and with `submit_move` among them, and the Turn message template may
use only `{fen}`, `{side_to_move}`, `{move_number}` and `{opponent_last_move}`.

### Length limits on Harness content (2026-12-09, #152)

The API refuses longer text with a 422 `validation_failed` naming the field, and the form stops
typing at the limit. The limits are characters, not tokens. They bound what a Harness version can
hold, so a version that exceeds one cannot be made. No stored version comes close.

| Field | Limit | Longest seeded | Why this value |
| --- | --- | --- | --- |
| Name | 200 (since #28) | 14 | A label, not prose. One line: line breaks and other control characters are refused (#190), since the name is written into PGN headers. |
| System prompt | 16,000 | about 350 (`native-bare-v2`) | About 4,000 tokens: room for strategy guidance, worked examples or a long persona, which later Harness versions may try. It stays well inside every lineup Model's context window. |
| Turn message template | 4,000 | about 170 | It is rendered and sent with every model call of every Turn, so it is the costliest text per Game. 1,000 tokens leaves room for a richer per-Turn frame. |
| No-tool-call reminder | 1,000 | 75 | A nudge back to the Tools after a reply without a tool call, not a second prompt. |
| Change note | 2,000 | 103 | A paragraph on what changed and why. Stored stripped; a blank note is refused. |
| Agents named when queueing Game pairs | 16 | 2 per Experiment | 16 Agents make 120 pairings. The lineup has three Models, so this is far above any planned Experiment and only stops a runaway request. |

A long system prompt makes each model call cost more. The spend estimate (#27) assumes a typical Turn
of 6,000 input tokens until an Agent has played, so a version near the limit is underestimated for its
first Games. Once it has played, the estimate uses the measured cost.

**Since #348** the API also refuses what it could not store or would not end: a NUL character in any of these texts, a limit
of the Turn budget above 1,000,000 (no version comes near it), and a format in a placeholder of the Turn message
template (`{fen:>80}`): Python fills any width it is given, so the message could grow without end. No seeded version has any
of the three; a version stored before plays on as it is.

## Turn budget defaults

See ADR-0010. Each Harness version records its own values; these are the defaults.

| Limit | Default | On exceeding |
| --- | --- | --- |
| Model calls per Turn | 15 | Forfeit (Game lost) |
| Output tokens per model call | 8K non-reasoning / 16K reasoning | Call ends without an action (counts as a call) |
| Illegal move attempts per Turn | 5 (3 in `native-bare-v1`; raised 2026-12-06, research-design §7) | Forfeit |
| Malformed tool calls per Turn | 3 | Forfeit |
| Note length | 500 characters | Truncated and flagged |
| Wall-clock time | none | — (latency is recorded) |

**How the limits are counted (#18).** A Turn forfeits when a count **reaches** its limit: the 3rd Illegal
move attempt or the 3rd Malformed tool call, and the 15th model call that ends without an accepted move.
A reply cut off at the output-token limit, or one without a tool call, is a model call without an action:
the Agent gets the reminder message and the Turn goes on. Model calls that fail for good are not counted;
they abort the Game (ADR-0016). Malformed tool calls are: an unknown tool name, arguments that are not a
JSON object, or arguments the MCP server rejects against the tool's schema. Since #350 "not a JSON object"
includes JSON that KingsTurn cannot use: an integer of more than 4,300 digits, 100 or more nested levels, or half
of a surrogate pair (`"\ud83d"` alone). Before, these aborted the Game as an `internal_error`. One case was accepted
before: a move with half a surrogate pair in an argument the Tool does not have. No text was added or reworded
(under `text` a block that cannot be read gets `the tool call block is not valid JSON.`). The Agent is told
`Malformed tool call: …` with the reason, which KingsTurn writes itself (see *Refused arguments* below). Tool calls that
come after an accepted move in the same reply are recorded as `skipped` and not run.

**Refused arguments (2026-12-26, #390, research design §38).** When the arguments don't fit the Tool's schema, the
Agent is told what is wrong with each and what it sent:

- `Malformed tool call: the arguments do not fit submit_move: "move" is missing. You sent {"square": "e4"}.`
- `Malformed tool call: the arguments do not fit submit_move: "move" must be a string. You sent {"move": 5}.`

More than one problem is joined by `; `. What was sent is shown as JSON and cut after 200 characters, with `…`. Until this
change the MCP SDK (2.3) and Pydantic wrote the text: `Error executing tool submit_move: 1 validation error for
submit_moveArguments …`, over four lines with a link. Which calls are refused has not changed, nor has the count toward
the Turn budget. No version changes, neither of a Tool set nor of the `text` protocol: this date is the record, and the
thesis cites no Experiment from before it. A Game in which an Agent read the old text is found by
`tool_calls.result LIKE 'Malformed tool call: Error executing tool%'` (which also finds a Tool that crashed); do not pool
such a Game with later ones. The local development database had none on 2026-12-26; the deployed one was not checked.

A Tool that crashes used to give a Malformed tool call too. It now aborts the Game as an `internal_error` (ADR-0016),
because the fault is KingsTurn's and not the Agent's.

**Empty replies (#55).** A reply with neither content nor a tool call (typically a reasoning Model that
spent the whole output budget on reasoning) counts as a model call and is stored with its raw response,
but it is **not** appended to the conversation: the next request ends with the previous messages and the
reminder message. Sending back an assistant message with `content: null` and no tool calls is a shape
OpenAI-style endpoints may reject, which would abort the Game for a call the Turn budget treats as merely
wasted. Replies with text are still sent back.

**Stored text and NUL characters (#56, ADR-0017).** Postgres cannot store U+0000, so a NUL in Model or
Provider text is stored as ␀ (U+2400) and the row's `nul_replaced` flag is set (model calls, tool calls,
infrastructure events). The Model sees the original; raw requests and parsed responses never contain a
raw NUL (JSON escapes it), so they stay byte for byte. In analysis, ␀ on a flagged row means a replaced
NUL.

## Chess rules

Applied by `kingsturn.domain.chess_rules` since #44 (python-chess underneath).

- **Reading a submitted move.** Surrounding whitespace is ignored. UCI is tried first (case-insensitive,
  `e1h1` castling accepted), then SAN (`O-O` and `0-0`, with or without `+`/`#`). Anything else is an
  Illegal move attempt. The Agent is told one of these reasons:
  - `No move was given.`
  - `<move> is not a legal move: you have no piece on <square>.` (UCI)
  - `<move> is not a legal move: none of your pieces can move to <square> as named (you have no <piece>).` (SAN)
  - `<move> is not a legal move: your <piece> on <square> is blocked by the <colour> <piece> on <square>.` (pawn push or rook/bishop/queen slide, SAN and UCI)
  - `<move> is not a legal move: it would leave your king in check.` (SAN and UCI)
  - `<move> is ambiguous: more than one piece can make it. Add the origin file or rank (e.g. Rae1).`
    (the example is built from the lowest-square candidate)
  - `<move> is not a legal move: a pawn reaching the last rank must name its promotion piece (e.g. e7e8q).` (UCI)
  - `<move> is not a legal move: <square> is occupied by your own <piece>.` (UCI)
  - `<move> is not a legal move: your <piece> on <square> cannot move to <square>.` (UCI, the piece cannot make that move)
  - `<move> is not a legal move in this position.` (fallback: SAN moves no other reason covers, and the null move)
  - `<move> cannot be read as a move in SAN (e.g. Nf3) or UCI (e.g. g1f3).`
  - When the rejected text names a move already played in this Game, the reason above is followed by
    ` <move> was already played on move <N>.` (see "Illegal move kind" below).
- **Endings.** Checkmate, stalemate and insufficient material end the Game. Threefold repetition and
  the fifty-move rule end it **as soon as a draw could be claimed**, because Agents have no way to claim
  one. As in python-chess, a draw can also be claimed when the side to move has a move that would
  complete it, so the Game ends one ply before the third occurrence or the hundredth halfmove when such a
  move exists. A forfeited Turn loses the Game (ADR-0010). The Tools (Tool set version 2) and the
  Referee's search use the same rule, `game_outcome` (#147).
- **Changed on 2026-12-17 (#284, python-chess 2.0).** At 99 halfmoves any legal move that is not a capture or a pawn
  move makes the fifty-move draw claimable, also one that mates or stalemates (FIDE 9.3). Before, a move after which
  the opponent had no legal move did not count. Only a Game in which *every* such move mates or stalemates ends
  differently: it is now drawn at that point, where before the move was played and could win the Game.

## Provider retry policy

Provider failures are never charged to the Agent (ADR-0010), but how long KingsTurn waits for a Provider
decides how long a Turn can stall. Policy of the Foundry adapter since #42 (`foundry.py`; which answers count
as such a failure is in `foundry_wire.py`):

| Setting | Value |
| --- | --- |
| Retried | timeouts, connection errors, HTTP 408, 429, 500, 502, 503, 504, a 200 with a non-JSON body |
| Attempts per model call | 5 |
| Wait the Provider asks for | `retry-after-ms`, else `retry-after` (seconds). Honoured up to **120 s**. Negative, infinite, NaN or unreadable values are ignored. |
| Above 120 s | quota exhausted: the call fails at once, logged with `quota_exhausted`, no retry |
| No wait given | exponential backoff with full jitter: uniform in [0, min(2^attempt, 60)] s |
| Deadline per model call | 600 s from the first attempt; a retry whose wait would end later is not made |

Every retried attempt is kept in the model call's `transient_failures` (status, requested wait, latency,
body, and whether it may have been billed).

**Failure attribution (#43).** Who a failed model call is charged to decides Game results, because a
forfeited Turn loses the Game (ADR-0010):

| Outcome | Cause | Charged to |
| --- | --- | --- |
| `ProviderUnavailable` | 408, 429, 5xx, timeouts, connection errors, non-JSON 200, token endpoint outage | nobody: infrastructure event |
| `ModelClientNotConfigured` | 401, 403, 404, Entra authentication failure (azure-core `ClientAuthenticationError`, incl. `CredentialUnavailableError`; #153) | nobody: operator fault, the run stops |
| `ModelRequestRejected` | 400, 422: the Provider refused this request | decided by the Agent loop (#18) |
| `MalformedResponse` (a `ModelRequestRejected`) | 200 whose body is not a well-formed completion; raw body kept | decided by the Agent loop (#18) |
| any other exception (#54) | a KingsTurn bug, an MCP tool-server fault, an unrenderable Turn message template | nobody: `internal_error` event, Game aborted — unless the Turn was already decided: an accepted move stands (#58), and since #370 a Forfeit does too |

Since #354 a tool call's name and id and the finish reason are stored at any length. Before, a name or an id of more than 200
characters or a finish reason of more than 32 could not be stored, so the Turn's trace was lost and the Game aborted; now an
overlong name is an unknown Tool like any other, a Malformed tool call. None was ever seen in a Game.

A read timeout is marked `possibly_billed`: the Provider may have run the request, so its tokens may be
missing from the cost totals. The failed attempts before the final failure of an aborted call are kept
too, from 2026-12-07 on (see "Earlier attempts of an aborted model call" below).

## Sampling and scheduling defaults

| Setting | Default | Note |
| --- | --- | --- |
| Temperature | 1.0 for every Model | Only value all Models accept (o4-mini is fixed at 1). Harness setting. |
| Reasoning effort | `medium` where settable (o4-mini, gpt-oss-120b) | Phi-4-reasoning has no control. |
| Seed | One per Game, drawn when it is queued (random 31-bit integer) and stored on the Game; sent with every model call of the Game to deployments known to accept it | Azure does not guarantee determinism. Accepted by: `gpt-4.1-mini` (Azure OpenAI reference). Every other Model gets none until a real check shows it accepts `seed` (ADR-0026). |
| Starting positions | One versioned Opening suite per Experiment (`experiments.opening_suite`, default `v1`) | Suite `v1` below. |
| Colours | Game pairs, colours swapped | Never chosen by hand. Pair *i* of a pairing starts from suite position *i* (from the first again after the last); its first Game has the first-named Agent as White. |
| Queue order | Oldest first; a batch in the order scheduled | Pairings of a round-robin in the order of the Agents, each pairing's pairs in suite order (#26, ADR-0026). |

Temperature 1.0 and `reasoning_effort` are Harness version settings. Both seeded Harness versions use
temperature 1.0 and no reasoning effort, because their Models (gpt-4.1-mini, Llama-3.3-70B-Instruct)
have no reasoning control. A Harness version for o4-mini or gpt-oss-120b sets `medium`.

### Opening suite `v1` (2026-12-07, #26)

`kingsturn.domain.opening_suite.OPENING_SUITE_V1`. The standard position plus eleven main lines of
common openings, chosen by hand because they are well known and level, at most ten plies deep, with equal
material. **Their balance has not been measured with the Referee yet.** Positions are numbered from 0.
The FEN is what python-chess reaches by playing the moves.

| # | Name | Moves | FEN |
| --- | --- | --- | --- |
| 0 | Standard starting position | — | `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1` |
| 1 | Italian Game, Giuoco Piano | `e4 e5 Nf3 Nc6 Bc4 Bc5` | `r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4` |
| 2 | Ruy Lopez, Morphy Defence | `e4 e5 Nf3 Nc6 Bb5 a6` | `r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4` |
| 3 | Sicilian Defence, Najdorf | `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6` | `rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6` |
| 4 | French Defence, Classical | `e4 e6 d4 d5 Nc3 Nf6` | `rnbqkb1r/ppp2ppp/4pn2/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR w KQkq - 2 4` |
| 5 | Caro-Kann Defence, Classical | `e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5` | `rn1qkbnr/pp2pppp/2p5/5b2/3PN3/8/PPP2PPP/R1BQKBNR w KQkq - 1 5` |
| 6 | Queen's Gambit Declined | `d4 d5 c4 e6 Nc3 Nf6` | `rnbqkb1r/ppp2ppp/4pn2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4` |
| 7 | Slav Defence | `d4 d5 c4 c6 Nf3 Nf6` | `rnbqkb1r/pp2pppp/2p2n2/3p4/2PP4/5N2/PP2PPPP/RNBQKB1R w KQkq - 2 4` |
| 8 | King's Indian Defence | `d4 Nf6 c4 g6 Nc3 Bg7 e4 d6` | `rnbqk2r/ppp1ppbp/3p1np1/8/2PPP3/2N5/PP3PPP/R1BQKBNR w KQkq - 0 5` |
| 9 | Nimzo-Indian Defence | `d4 Nf6 c4 e6 Nc3 Bb4` | `rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4` |
| 10 | English Opening, Reversed Sicilian | `c4 e5 Nc3 Nf6` | `rnbqkb1r/pppp1ppp/5n2/4p3/2P5/2N5/PP1PPPPP/R1BQKBNR w KQkq - 2 3` |
| 11 | Réti Opening | `Nf3 d5 g3 Nf6 Bg2` | `rnbqkb1r/ppp1pppp/5n2/3p4/8/5NP1/PPPPPPBP/RNBQK2R b KQkq - 2 3` |

Position 11 has Black to move. Within a pair that does not matter, since both Agents get the same
position with each colour.

## Cost and spending caps

Azure for Students credit: $100, expires 2027-11-30.

| Guard | Default |
| --- | --- |
| Cost per Turn | Recorded from token counts × Price table version |
| Spending cap per Experiment | `experiments.spending_cap_usd`, default $10; checked before each Game (#27) |
| Global spending cap (model tokens) | $60 (`KINGSTURN_GLOBAL_SPENDING_CAP_USD`, #27) |
| Tests / CI | Fake model, zero tokens |
| Development | gpt-oss-120b (cheap, 5000K tokens/min quota) |
| Azure budget alerts | 50 / 75 / 90 % of credit (owner creates in portal) |

First estimate (2026-12-03, ±2–3×, unverified prices): about $0.10–0.51 per Agent per Game for
Tier 1 Models and Tier 2 open-weight Models; about $2.16 for o4-mini.

Measured (2026-12-04, #69, Price table v1, same prices as v2): one gpt-4.1-mini self-play Game under
`native-bare-v1` cost **$0.01005**. That is 62 Turns, 78 model calls, 20,287 input and 1,212 output
tokens, so **$0.000162 per Turn** and about **$0.005 per Agent per Game**, 20–100× below the first
estimate. A Turn with Illegal move attempts costs 2–3× a clean one. Re-estimate each Harness bottom-up
from tokens per call, since richer Tool sets and reasoning Models will cost more.

### Spend estimate, assumptions v1 (2026-12-07, #27)

The Spending caps compare the spend so far plus a **Spend estimate** of the next Game with each cap
(`domain/spending.py`, `ESTIMATE_ASSUMPTIONS_V1`). The same estimate is served for planned Game pairs
by `POST /api/experiments/{id}/game-pairs/estimate`.

| Assumption | v1 | Why |
| --- | --- | --- |
| Turns per side | 60 | The one measured Game had 62 Turns in all; 60 per side leaves room for long Games |
| Agent that has played | its mean cost per fully priced Turn × 1.5 | Measured, with margin for Positions harder than the ones played so far |
| Agent that has not played | 3 model calls per Turn, each 6,000 input tokens + the Harness's `max_output_tokens`, priced with the current Price table | A typical Turn with a retry or two, never assuming a short reply |
| Model without a price | estimate unknown, Game not started | Its spend would be invisible to the caps |

With Price table v1 and `max_output_tokens` 8,000, a first Game between the seeded gpt-4.1-mini and
Llama-3.3-70B-Instruct Agents is estimated at **$4.5252** ($2.736 + $1.7892). That is about 280× the
measured cost per Turn ($0.000162 against about $0.046 assumed for gpt-4.1-mini), so the first Game of
a new Agent needs about $4.50 of headroom under its cap; from then on its measured cost is used. A
change to these numbers is a new version, recorded here.

### Where the spend is read (2026-12-09, #33)

The **Spending screen** (`GET /api/spending`) and each Experiment's **Cost tile** (a tab before #215)
(`GET /api/experiments/{id}/cost`) read the same sums of `model_calls.cost_usd` the caps check
(research design §20). To cite a cost: the Cost tile's per-Agent cost per Move counts **every** Game
of the Experiment, Aborted ones included, while the leaderboard's (§18) counts finished Games only,
so the two can differ when a Game was aborted. Either is unknown when a model call had no price.

### Recorded Games

| Date | Game | White / Black | Harness | Result | Turns | Cost (v1) | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-04 | `c10947ad` | gpt-4.1-mini / gpt-4.1-mini | `native-bare-v1` | 1-0, Forfeit (`illegal_move_limit`) | 62 | $0.01005 | Slice 1 proof (#69); 17 Illegal move attempts; not an Experiment Game |

**Pre-baseline.** The Game above was played before three changes decided on 2026-12-06 (research-design §7):
rejection messages give a reason (#76), notation mismatches are recorded (#77), and each Illegal move
attempt's kind is stored (#79). No Experiment Game may be played until these ship together with
`native-bare-v2` (5 Illegal move attempts per Turn).

### Rejection wording change (2026-12-06, #76)

On 2026-12-06 the rejection messages above replaced the single "is not a legal move in this position."
(15 of the 17 rejections in `c10947ad` said nothing more). **Not versioned:** no Experiment Game exists
and `c10947ad` is pre-baseline, so the change ships before `native-bare-v2` and becomes part of that
baseline. The `<move> is not a legal move: it would leave your king in check.` message lost its
"in this position" (wording unified); the ambiguity example is now built from the position instead of
the fixed "Nhg3".

### Notation mismatch (2026-12-06, #77, ADR-0020)

A new metric, stored as `tool_calls.notation_mismatch` (`GET /api/games/{id}`: `notation_mismatch`). On
the tool call that submitted an **accepted** move it is `true` or `false`; `NULL` for every other call
(rejected moves, other tools, malformed or skipped calls) and for every row recorded before this change.
Exact rule (SAN only; UCI has no signs and is always `false`):

- `x` in the text and the move is not a capture (en passant counts as a capture): `true`;
- `+` in the text and the move gives no check: `true`;
- `#` in the text and the move is not checkmate: `true` (a `+` on a mating move is `false`: mate is check);
- an omitted sign is never a mismatch (`Bg5` for `Bg5+`, `Bxc3` for `Bxc3+`).

**What the Agent sees is unchanged:** the move is played as python-chess resolved it (`Bxf6` onto an
empty f6 is played as `Bf6`) and the reply is still "Move accepted: <SAN>." naming the move actually
played, with no mention of the mismatch. So no Harness version changes and it ships before
`native-bare-v2` as part of the baseline. The Turn's move (`move_san`) is the move played.

### Illegal move kind (2026-12-06, #79)

Every rejected move is stored with an **Illegal move kind** (`tool_calls.illegal_move_kind`, also in
`GET /api/games/{id}` as `illegal_move_kind`). Exactly seven stable values. The kind is picked by the
same branch of `read_move` that picks the reason, and the mapping is:

| Stored value | Meaning | Reasons (see "Chess rules") |
| --- | --- | --- |
| `already_played` | the text names a move already played in this Game | any reason, plus the ` was already played on move <N>.` sentence |
| `no_own_piece` | no own piece on the origin square / none of that kind | "you have no piece on <square>"; "none of your pieces can move to <square> as named" |
| `piece_cannot_move_there` | the piece cannot make that move | "cannot move to"; "occupied by your own <piece>"; "must name its promotion piece"; the fallback "is not a legal move in this position." (including the null move) |
| `path_blocked` | a pawn push or slide is blocked | "is blocked by the <colour> <piece> on <square>" |
| `leaves_king_in_check` | the move would leave the king in check | "it would leave your king in check" |
| `ambiguous` | more than one piece can make it | "is ambiguous" |
| `unreadable` | not SAN or UCI, or empty | "cannot be read as a move"; "No move was given." |

`NULL` (JSON `null`) for accepted moves, other tools, malformed or skipped calls, and every row
recorded before this change (not backfilled).

**Precedence of `already_played`.** It is checked first, from the board's own move history
(`board.move_stack`), never from anything outside `read_move`'s inputs. The rejected text is compared
with the SAN of every past move (either side) with check, capture and promotion signs ignored and
`0-0` read as `O-O`; SAN is compared **case-sensitively**, so a rejected bishop move `Bxc3` is not
reported as the earlier pawn move `bxc3`. The UCI of every past move is compared case-insensitively.
The latest match names the move number.

**Change in what the Agent sees (2026-12-06, not versioned):** a reason for a rejected move that was
already played now ends with `<move> was already played on move <N>.`, e.g. `a5 is not a legal move in
this position. a5 was already played on move 3.` Not versioned for the same reason as #76: no
Experiment Game exists yet, so it becomes part of the `native-bare-v2` baseline.

### Sweep of a Game decided by a Forfeit (2026-12-07, #100)

Before #100 the start-up sweep aborted a Game whose worker died after its Forfeit Turn was stored and
before the Game was closed. That Game is now finished as a loss for the forfeiting side (result `1-0`
or `0-1`, termination `forfeit`, its Forfeit reason, PGN as a normal Forfeit). **Not migrated:** no
Experiment Game exists yet and no stored Game was changed, so any Game already aborted this way keeps
its `aborted` status and `*` result in the database. Any future analysis that counts such Games as
Aborted Games (not Forfeit losses) must say so.

### Sweep of a Game ended by its last Move (2026-12-07, #119)

**Research-data change.** Before #119 the start-up sweep aborted a Game whose worker died after storing a
Move that ended it by the rules (checkmate, stalemate, insufficient material, the 75-move or fivefold
rule, a threefold or fifty-move claim). That Game is now **finished** by the rules, with the result,
termination and PGN the runner would have written, so it counts in Experiment results as a win or a draw.
Games not ended by the rules are aborted as before. **Not migrated:** no stored Game was changed, so any
Game already aborted this way keeps its `aborted` status and `*` result in the database. Any future analysis
that counts such Games as Aborted Games (not decided over the board) must say so.

### Earlier attempts of an aborted model call (2026-12-07, #98)

**Research-data change.** Before #98 an aborted Game's trace kept only the final failure (one
`provider_unavailable` event). The failed attempts before it, which the Foundry adapter collected and
attached to the error, were dropped, although they may have been billed. From this version on, an
aborted Turn stores each earlier failed attempt of the failing call as a `transient_failure` event (status
code, Retry-After, latency, raw response, `possibly_billed`), in the order they happened, followed by the
final `provider_unavailable` event, which is unchanged. This is the same record a successful call's retried
attempts already had.

**Linking decision.** The failed call produced no response, so it has no model-call record and no
sequence number. Its earlier `transient_failure` events carry the sequence that call would have had: the
number of model calls already stored in the Turn, plus one. The final `provider_unavailable` event carries
no sequence, as before. So in an aborted Turn, `transient_failure` events whose `model_call_sequence` is
not the sequence of any stored model call are the earlier attempts of the aborted call. The event kind tells
them from the final failure. No new field or schema change was made.

**Not migrated.** Games aborted before this version keep the trace they were stored with. Counts of
`transient_failure` events and of `possibly_billed` attempts are therefore not comparable between Games
aborted before and after 2026-12-07; any analysis that pools them must split on the Game's start date.

### Interrupted Turn of an Orphaned Game (2026-12-07, #131)

**Research-data change.** Before #131 an Orphaned Game (its worker died mid-Turn) was aborted with an empty
interrupted Turn carrying only the `orphaned` event. The model calls that Turn had made were lost from the
trace and from the cost, although they were billed. From this version on, the interrupted Turn is the
Turn in progress as last saved (after its last model call or tool call): its Turn message, model calls with
tokens and cost, tool calls and events, then the `orphaned` event. A Turn that had already accepted a move or
reached a Forfeit is still stored as aborted, with no move: a Turn never stored never counts as played.

**Not migrated.** Games aborted before this version keep their empty interrupted Turn. The cost of aborted
Games is therefore understated before 2026-12-07 (by at most one Turn per Game). Aborted Games are not
counted in Experiment results (ADR-0016), so this affects spend accounting only, not move-quality results.

### Model-call recording refactor (2026-12-07, #103)

**No research-data change.** The model-call recording module (`application/model_call_recording.py`) takes
over the translation of model-call outcomes into the trace. It reproduces the stored trace exactly:
model-call records (raw request and response, tokens, latency, retries, finish reason, cost, Price table
version), Infrastructure events (kinds, messages, status codes, Retry-After, latency, `possibly_billed`, raw
exchange), their `model_call_sequence` links (including the would-be sequence of #98) and the final
event's unset sequence. Pricing is unchanged: `play_turn` takes the Price table as an optional parameter
that defaults to the current table (`PRICE_TABLE_V1`, version `v1`). The Game runner does not pass a table,
so every Game is priced as before. No migration, no schema change, and no change to the `v1` table.

The stored strings of `InfrastructureEventKind` are unchanged, and the aborted-Game earlier attempts keep
the same linking as the #98 entry above.

### Provider-reply schema (2026-12-08, #153)

**Small research-data change, at the edges only.** The Foundry adapter now reads a 200 reply through a
strict schema instead of hand-written checks. Every recorded Foundry reply (`tests/fixtures/foundry`) is
read to the same model-call record as before, and every event kind, status code and raw request/response
that a real reply can produce is unchanged. What differs:

- The message of a `request_rejected` event for a malformed 200 reply now names the first field that
  failed, e.g. `HTTP 200 with a body that is not a chat completion (choices: Field required): …` where it
  used to say `HTTP 200 without choices: …`. Analyses must not match on that message text.
- A reply whose `usage` is a falsy non-object (`0`, `""`, `false`, `[]`), or whose `message` or
  `completion_tokens_details` is, was read as zero tokens; it is now a malformed reply
  (`request_rejected`, raw body kept). No such reply has been seen from Foundry.
- A token-provider error that is not one of azure-identity's named errors (`ClientAuthenticationError`,
  which `CredentialUnavailableError` and `AuthenticationRequiredError` subclass) was recorded as
  `not_configured`; it is now a KingsTurn bug and recorded as `internal_error`. azure-identity raises
  only the named errors, so no stored Game is affected.

No migration and no schema change.

## Harness versions

| Harness id | Version | Date | Change | PR |
| --- | --- | --- | --- | --- |
| `native-bare-v1` | 1 | 2026-12-04 | First Harness version, seeded for Slice 1 | #18 |
| `native-bare-v2` | 2 | 2026-12-06 | Illegal move attempts per Turn 3 → 5; system prompt says "Five illegal moves"; nothing else changed | #81 |

### `native-bare-v1`

Seeded by `kingsturn.adapters.persistence.seed` (fixed id `…0101`). Tool set `bare`, Tool-call protocol
`native`, temperature 1.0, no reasoning effort, default Turn budget (15 / 8000 / 3 / 3 / 500).

System prompt:

```text
You are playing a game of chess against another AI agent.
On each turn you are told the position. Choose one legal move and submit it by calling the submit_move tool, in SAN (e.g. Nf3) or UCI (e.g. g1f3).
If a move is illegal you are told why and may try again. Three illegal moves in one turn lose the game.
```

Turn message template (`{opponent_last_move}` is `none` on the first move):

```text
Position (FEN): {fen}
You play {side_to_move}. It is move {move_number}.
Your opponent's last move: {opponent_last_move}.
Submit your move with the submit_move tool.
```

Reminder after a reply without a tool call:

```text
You did not call a tool. Submit your move by calling the submit_move tool.
```

Seeded Agents: `gpt-4.1-mini · native-bare-v1` and `Llama-3.3-70B-Instruct · native-bare-v1`, both in
the Experiment "Slice 1: native-bare-v1 smoke test".

### `native-bare-v2`

Seeded by `kingsturn.adapters.persistence.seed` (fixed id `…0102`). Identical to `native-bare-v1` except
two things: the limit of Illegal move attempts per Turn is **5** (was 3) and the system prompt says "Five"
(research-design §7, update 2026-12-06, decision 4). Tool set `bare`, Tool-call protocol `native`,
temperature 1.0, no reasoning effort, Turn budget 15 / 8000 / **5** / 3 / 500.

System prompt:

```text
You are playing a game of chess against another AI agent.
On each turn you are told the position. Choose one legal move and submit it by calling the submit_move tool, in SAN (e.g. Nf3) or UCI (e.g. g1f3).
If a move is illegal you are told why and may try again. Five illegal moves in one turn lose the game.
```

Turn message template (unchanged from v1; `{opponent_last_move}` is `none` on the first move):

```text
Position (FEN): {fen}
You play {side_to_move}. It is move {move_number}.
Your opponent's last move: {opponent_last_move}.
Submit your move with the submit_move tool.
```

Reminder after a reply without a tool call (unchanged):

```text
You did not call a tool. Submit your move by calling the submit_move tool.
```

Seeded Agents: `gpt-4.1-mini · native-bare-v2` (`…0203`) and `Llama-3.3-70B-Instruct · native-bare-v2`
(`…0204`), both in a **separate** Experiment, "Slice 1: native-bare-v2 baseline" (`…0002`). The v1 Agents
stay in "Slice 1: native-bare-v1 smoke test"; the #69 Game and any other v1 Games are pre-baseline and are
not pooled with v2 Games (Ratings and metrics are per Experiment). Seeding an existing database inserts
only the missing v2 rows and never touches the v1 rows.

### Tool set `bare`, version 1

`submit_move(move: string)`. Description sent to the Model: "Submit your chess move in SAN (e.g. Nf3) or
UCI (e.g. g1f3). A legal move ends your turn; an illegal one is explained and you may try again."
Parameter description: "The move in SAN or UCI." Results: `Move accepted: <SAN>.` or
`Illegal move: <reason>` (reasons under *Chess rules*).

**Unchanged by #99 (2026-12-07, spec #90):** the Turns' Tools now return a Tool call outcome instead of
leaving flags behind. The descriptions, the parameter schema, the result texts and the stored trace are
byte-for-byte the same, pinned by a test, so there is no new Tool set version and no new Harness version.
Existing Games read the same.

**Unchanged by #101 (2026-12-07, spec #90):** the classification of malformed calls (unknown Tool, arguments
that are not a JSON object, a call the server refuses) moved from the Agent loop into the Turns' Tools. The
Tool descriptions, parameter schema, the `Malformed tool call: ` texts and the stored trace are byte-for-byte
the same, so the `bare` Tool set stays version 1 and no Harness version changes.

## Metric definitions

Version 1, decided 2026-12-03, implemented 2026-12-07 (#125, `backend/src/kingsturn/domain/move_quality.py`;
stored with every Evaluation set as `metric_definitions_version = "v1"`). **Winning chances** W ∈ [−1, 1]
from an Evaluation in centipawns: W = 2 / (1 + exp(−0.00368208 · cp)) − 1 (Lichess), with cp capped at
±1000 first (as Lichess does). Mate scores map to W = ±1. Δ = the mover's loss in W between the position
before the move (the Referee's best line) and after it (the Referee's best line there, negated).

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

### How v1 is applied (2026-12-07, #125)

Details the table above leaves open, fixed when v1 was implemented. Exact values come from the
Lichess source (`lila/modules/analyse/.../AccuracyPercent.scala`, `scalachess/.../eval.scala`, read on
2026-12-07):

- **Class of the top move.** A Move equal to the Referee's top move (MultiPV 1) is **Best**, or **Great**,
  whatever its Δ. The search of the next position can disagree with the search before it, so a top
  move can show Δ ≥ 0.10; it is still Best (researcher's decision, 2026-12-07). Δ is stored as measured.
  Every other Move is classed by Δ alone.
- **Great.** The top move, where the second line loses at least 0.20 W against it:
  W(line 1) − W(line 2) ≥ 0.20 (at cp 0 vs −111 it is Great, at 0 vs −110 it is not). With only one
  legal move there is no second line, and the move is Best, never Great (a forced move is not a find).
- **Negative Δ.** A Move can turn out better than the Referee expected; Δ is then negative and the Move
  is Good (if it is not the top move).
- **Accuracy per move** (Lichess, verbatim): with win% = 50 + 50·W for the mover, 100 if the win% did not
  drop, otherwise 103.1668100711649 · exp(−0.04354415386753951 · drop) − 3.166924740191411, **plus 1**
  (Lichess's "uncertainty bonus"), clamped to [0, 100].
- **Accuracy per Game and per Agent** is the plain mean of the per-move Accuracy. **Difference from
  Lichess:** Lichess's game Accuracy is the mean of a volatility-weighted mean and a harmonic mean.
  v1 keeps the plain mean decided on 2026-12-03; analysis can recompute Lichess's from the stored
  per-move values.
- **Mate. Difference from Lichess:** Lichess converts a mate to ±1000 cp (W = ±0.951); v1 maps it to
  W = ±1, as decided on 2026-12-03. Checkmate on the board is mate 0 for the side to move (W = −1).
- **Centipawn loss** per move = max(0, cp before − cp after) for the mover, each capped at ±1000 and a
  mate counted as ±1000, then capped at 1000. The average is over the Agent's (or the Game's) Moves.
- **Positions not searched:** checkmate (mate 0); stalemate, insufficient material and any position where
  a draw can be claimed (0 cp), since KingsTurn ends the Game there. Every other position is searched with
  its move history, so the Engine knows earlier repetitions.
- **Forfeited Turns** have no Move and are not judged; an aborted Game is not evaluated.

### Rating and leaderboard, as applied (2026-12-09, #31)

`backend/src/kingsturn/domain/ratings.py` and `application/experiment_results.py`; served by
`GET /api/experiments/{id}/results`. Reasoning in research design §12 (update) and §18.

- **Input:** the Experiment's finished Games, in queue order. A result `1-0` / `1/2-1/2` / `0-1` gives
  White 1 / ½ / 0. A Forfeit is the loss already stored as the result. Aborted Games are not counted.
- **Model:** Bradley–Terry, P(i beats j) = 1 / (1 + exp(θⱼ − θᵢ)), with a draw as half a win and half
  a loss. **Prior:** each Agent also draws one virtual Game with a reference Agent of θ = 0.
- **Fit:** the exact maximum likelihood, by Newton's method with step halving, until no θ moves more
  than 10⁻¹⁰.
- **Scale:** Rating = 1500 + (400 / ln 10) · (θ − mean θ). The Experiment's mean Rating is 1500, and a
  400-point difference is 10:1 odds.
- **Interval:** 95%, the 2.5th and 97.5th percentiles of the Rating over 1,000 bootstrap resamples of
  Game pairs (seed 31). A pair is a Game and the earliest unpaired Game between the same two Agents,
  from the same start position, with the colours swapped. A Game with no partner is a unit of its own.
- **Provisional:** an Agent with fewer than 10 finished Games.
- **Worked examples** (the tests): A beats B 2–0 gives 1675.80 / 1324.20. A scores 3 of 4 (draws or
  not) gives 1582.42 / 1417.58.
- **Leaderboard rates:** Blunders per 100 judged Moves; Illegal move attempts and Malformed tool calls
  per 100 Turns; tool calls per Turn (skipped calls left out); cost per Move (null if any model call is
  unpriced); latency per Turn (the sum of its model calls' latency). Accuracy, average centipawn loss
  and the move-class counts are over the Agent's Moves in the **oldest** Evaluation set of each finished
  Game (Referee settings v1).

### Results views 4–8, as applied (2026-12-09, #32)

`backend/src/kingsturn/domain/game_phases.py`, `application/experiment_results.py`; served in each
leaderboard row of `GET /api/experiments/{id}/results`. Reasoning in research design §19. Same
finished Games and oldest Evaluation sets as the leaderboard.

- **`accuracy_by_phase`:** mean Accuracy of the Agent's judged Moves in each phase of the position
  before the Move. Endgame: at most 6 queens, rooks, bishops and knights on the board, both sides
  together. Opening: otherwise, full-move number ≤ 10. Middlegame: the rest. `null` for a phase with
  no judged Move.
- **`tool_calls_per_turn_by_tool`:** the Agent's calls of each Tool name over its Turns. Skipped
  calls are left out; Malformed and Illegal-move calls count, under the name the Model called.
- **`tool_sequences`:** the Agent's 5 most common sequences of tool-call names in a Turn (skipped
  calls left out; no call = the empty sequence), most Turns first, ties by name.
- **`illegal_move_attempts_by_move_number`:** per full-move number of the position before the Turn
  (FEN field 6), the Agent's Turns and Illegal move attempts. The chart pools them in bands of
  10 moves (1–10, 11–20, …) and shows attempts per 100 Turns in each band.
- **`turns`:** the Agent's Turns in the finished Games (the base of every per-Turn rate).
- **Quality vs cost:** `accuracy` against `cost_per_move_usd`, cost on a log axis; Agents with no
  Accuracy or no known non-zero cost are left out and named.
- **Figures:** SVG or PNG (2×) from each chart's Download buttons, always in the light theme.

## Referee settings

| Setting | Value |
| --- | --- |
| Engine | Stockfish 15.1, Debian bookworm package `stockfish=15.1-4` (ADR-0023); the name it reports is stored with every Evaluation set |
| Threads | 1 |
| Search limit | 1,000,000 nodes per position; no time limit |
| Hash | 64 MB, cleared before every position (`ucinewgame`) |
| MultiPV | 2 |
| When | After the Game: the worker evaluates every finished Game; `POST /api/games/{id}/evaluations` adds a set with other nodes / hash |

**Referee settings v1** (`REFEREE_SETTINGS_V1`, `backend/src/kingsturn/domain/referee.py`), decided
2026-12-07 (#125). Each Evaluation set stores its nodes, hash, threads and MultiPV, so sets with other
settings stay distinguishable. Measured: about 2 s per position in the dev container, and the same lines
on repeated searches. CI runs the real-Engine tests on Ubuntu's own `stockfish` package; only the image's
pinned version produces numbers for the thesis.

## Export bundle

The input to all thesis analysis (product design §8, research design §21): one zip per Experiment, from
"Download Export bundle" on the Experiment screen (`GET /api/experiments/{id}/export`). The notebooks in
`analysis/` read it.

### Format `kingsturn.experiment/3` (2026-12-12, #222; format 2 from #220, format 1 from 2026-12-09, #34)

Format 3 added `explanation_sentence_version` to each entry of `harness_versions` in `experiment.json`: the
Explanation sentence the version asks with, or `null`. Nothing else changed; a format 1 or 2 bundle reads as
`null`.


Format 2 added `tools` to each entry of `harness_versions` in `experiment.json`: the Tools in the order they are
offered. `tool_set` is the preset's name, or `custom`. Nothing else changed, so a notebook that does not read
the Tools reads both formats. In a format 1 bundle the Tools are those of `tool_set`.

The `format` field of `experiment.json` names the format; any change to a file or column bumps it.

| File | Content |
| --- | --- |
| `experiment.json` | The configuration, and every Game's header |
| `games.pgn` | Every Game that is over, annotated |
| `moves.csv` | One row per Move, with its judgement |
| `turns.csv` | One row per Turn, forfeited and aborted ones too |
| `tool_calls.csv` | One row per tool call, skipped ones too |
| `model_calls.jsonl` | One JSON object per answered model call, with its raw request and response |

**Rules for every file**

- **Which Games.** Finished and aborted Games are exported in full, in play order. A queued or running
  Game appears only in `experiment.json`'s `games`. **Results count finished Games only** (§18 of the
  research design), so filter on `game_status == "finished"` to match the Experiment's screen.
- **Which Evaluations.** Each Game's oldest Evaluation set, the one the Experiment's screen counts. The judgement
  columns are empty if the Game has none.
- **Values.** UTF-8; times are ISO 8601 in UTC (`2026-12-09T21:15:39.818612Z`); money is a USD decimal
  string without an exponent; an unknown or absent value is empty in CSV and `null` in JSON; booleans are
  `true` / `false`. CSV texts can hold line breaks, inside quotes.
- **Joining.** The CSV and JSONL rows start with the same nine columns: `game_id`, `game_status`, `ply`,
  `move_number`, `color`, `agent_id`, `agent`, `model`, `harness_version` (the last is its name). A Turn
  is `game_id` + `ply`. A tool call belongs to the model call of its Turn whose `sequence` is the tool
  call's `model_call_sequence`. `ply` counts from the standard initial position, so a Game from a suite
  position does not start at 1.

**`experiment.json`**

| Field | Content |
| --- | --- |
| `format`, `exported_at` | The format above, and when the bundle was made |
| `id`, `name`, `spending_cap_usd` | The Experiment |
| `agents` | `id`, `name`, `model`, `harness_version_id` |
| `harness_versions` | Each version in full, with its lineage, as `GET /api/harness-versions/{id}` serves it |
| `opening_suite` | `version` and its `positions` (`name`, `moves_san`, `fen`) |
| `evaluation_setups` | Each distinct setup the Games were judged with: `engine`, `referee_settings` (`nodes`, `hash_mb`, `threads`, `multipv`), `metric_definitions_version` |
| `price_tables` | Each Price table the costs used: `version`, `verified`, `usd_per_million_tokens` by Model (`input`, `output`, `reasoning`) |
| `games` | Every Game: `id`, `white_agent_id`, `black_agent_id`, `start_fen`, `seed`, `status`, `result`, `termination`, `forfeit_reason`, `started_at` (the queue time while queued), `finished_at`, `evaluated_at`, `evaluation_setup` (its index in `evaluation_setups`) |

**`moves.csv`**, after the nine shared columns

| Column | Content |
| --- | --- |
| `fen_before`, `game_phase` | The position before the Move and its Game phase |
| `move_uci`, `move_san` | The Move |
| `best_move_uci`, `best_centipawns`, `best_mate` | The Referee's best line before the Move, from the mover's view (either centipawns or mate) |
| `second_move_uci`, `second_centipawns`, `second_mate` | Its second line; empty with one legal move |
| `after_centipawns`, `after_mate` | The Evaluation after the Move, **from the opponent's view** (mate 0: checkmated) |
| `move_class` | `great`, `best`, `good`, `inaccuracy`, `mistake` or `blunder` |
| `winning_chances_before`, `winning_chances_after`, `loss` | Winning chances for the mover (−1 to 1), and their loss |
| `centipawn_loss`, `accuracy` | 0 to 1000, and 0 to 100 |

**`turns.csv`**, after the nine shared columns

| Column | Content |
| --- | --- |
| `fen_before`, `turn_message` | The position, and the Turn message as sent |
| `outcome` | `move`, `forfeit` or `aborted` |
| `move_uci`, `move_san`, `forfeit_reason` | The Move, or why the Turn was forfeited |
| `model_calls`, `tool_calls` | How many of each (skipped tool calls included) |
| `illegal_move_attempts`, `malformed_tool_calls` | The Strikes |
| `input_tokens`, `output_tokens`, `reasoning_tokens` | Sums over the model calls; output includes reasoning |
| `latency_ms`, `cost_usd` | Sums over the model calls; the cost is empty if any call had no price |
| `note_received`, `note_written`, `note_truncated` | The Notes of the `+memory` layer |
| `infrastructure_events` | The kinds of the Turn's Infrastructure events in order, separated by spaces |

**`tool_calls.csv`**, after the nine shared columns: `sequence`, `model_call_sequence`, `call_id`, `name`,
`arguments` (as the Model wrote them), `result` (as the Model was told), `validity`, `illegal_move_kind`,
`notation_mismatch`, `nul_replaced` (ADR-0017).

**`model_calls.jsonl`**, after the nine shared fields: `sequence`, `input_tokens`, `output_tokens`,
`reasoning_tokens`, `latency_ms`, `retries`, `finish_reason`, `cost_usd`, `price_table_version`,
`nul_replaced`, `raw_request`, `raw_response` (both as the exact stored text, not parsed). A failed
attempt that got no usable answer is an Infrastructure event, not a model call: only its kind is
exported, in `turns.csv`.

**`games.pgn`**, and the PGN of one Game ("Download PGN" in the Game viewer, `GET /api/games/{id}/pgn`)

- Each judged Move has a comment: `[%eval …]` (the Evaluation after the Move in pawns or `#` moves to
  mate, **from White's view**, as Lichess writes it), then its class, then the Referee's best move if a
  better one was there: `{ [%eval -0.60] Inaccuracy. Best was e4. }`. A mating Move has no `[%eval]`.
- Blunder, Mistake, Inaccuracy and Great also carry the PGN symbols `$4`, `$2`, `$6` and `$3`
  (`??`, `?`, `?!`, `!!`). Great is KingsTurn's own class, not a chess program's "brilliant".
- Headers: `Date` (the UTC day the Game started), `Annotator` (the Engine and its nodes), and
  KingsTurn's own `KingsTurnGameId`, `KingsTurnStatus` and `KingsTurnTermination`. An Aborted Game has
  the result `*`. A double quote in a header is written as a single one,
  and any run of whitespace as one space (#190).

## Experiments cited in the thesis

| Experiment | Date | Agents | Referee settings | Purpose | Result summary |
| --- | --- | --- | --- | --- | --- |
| _none yet_ | | | | | |
