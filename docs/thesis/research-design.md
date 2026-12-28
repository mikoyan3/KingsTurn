# Research design

The methodology of KingsTurn as it was decided, with the reasoning behind each decision. This is the
source for the thesis methodology chapter. Each section records the question, the decision, why, and
what was rejected. Binding decisions also have an ADR; terms are defined in [`CONTEXT.md`](../../CONTEXT.md);
the concrete lineup and harness versions are in [`experiments.md`](experiments.md).

Decisions were reached in a structured design interview on 2026-12-03 (see the [journal](journal.md)).

## 1. Research questions and what is measured

**Question:** What does the thesis claim, and what does it measure?

**Decision:**

- **RQ1:** Under the same Harness, how do Models of different families within one Tier differ in how
  they play chess as tool-using agents?
- **RQ2:** For a given Model, how do changes to the Harness (system prompt, tool set, settings) change
  its play and its tool use? Harnesses are refined over time, and each refinement is compared with the
  previous one.
- Games are **Agent vs Agent** only. No human or Engine opponents. Stockfish acts only as the referee
  that evaluates positions.
- Measures: Game results (win/draw/loss) and Rating; move quality (blunders, good and great moves);
  Illegal move attempts; Malformed tool calls; tool-use patterns; tokens, latency and cost per move.
- Games are started by hand by the researcher. Nothing runs on a schedule.

**Why:** The comparison of interest is between AI agents, not their strength against a fixed engine.
Per-move measures give one data point per Turn (about 40 per Game) where a result gives one per Game.
This matters on a small budget: a few dozen Games still produce over a thousand scored moves.
Running Games by hand keeps the researcher in control of spending while Harnesses are still being refined.

**Rejected:** Agents vs Stockfish at fixed strengths (answers a different question; can be added later).
A full Model × Harness grid as the main design (too expensive for the budget).

## 2. Experiments and Harness versions

**Question:** How are results from different setups kept apart?

**Decision:** An **Experiment** is a named group of Games among a chosen set of Agents, and the unit
every result is computed in. An Agent is a Model × **Harness version**. Harness versions are immutable
once used. Editing a Harness creates a new version. One Experiment may contain Agents with different
Harness versions, which allows head-to-head Games between harness variants. See
[ADR-0006](../adr/0006-experiments-and-immutable-harness-versions.md).

**Why:** Harnesses will change often during research. If a harness could be edited in place, a result
could no longer be tied to the prompt and tools that produced it. Allowing several Harness versions in
one Experiment lets a refinement be tested directly against its predecessor.

**Rejected:** One Harness version per Experiment (no direct head-to-head between harness variants).
Editable harnesses with a change log (results stop being reproducible). The term "analysis session"
(clashes with login sessions and AI-assistant sessions).

## 3. How Agents call Tools

**Question:** Only Phi-4 (Microsoft) and Llama-3.3-70B (Meta) have quota outside OpenAI, and Foundry
exposes no native tool calling for them. How can families other than OpenAI take part?

**Decision:** The **Tool-call protocol** is a Harness setting:

- `native` is the Provider's built-in function calling.
- `text` describes the tools in the prompt and parses one structured tool-call block per response.

Rules that keep `text` results fair:

- Comparisons between families use one protocol for every Agent in the Experiment.
- The parser is strict and versioned, and the raw output is always stored.
- Generation stops after the first tool-call block, so a Model cannot invent its own tool results.
- Submitting the move is a tool in both protocols.
- Malformed tool calls are counted separately from Illegal move attempts.
- A Model takes part on `text` only after passing a check on its malformed-call rate: below 10% on a
  fixed set of 20 positions, a threshold fixed before the check.
- An early Experiment measures the protocol effect by pitting gpt-4.1-mini `native` against
  gpt-4.1-mini `text`.

See [ADR-0007](../adr/0007-tool-call-protocol-is-a-harness-setting.md).

**Why:** Native function calling is itself structured text that the provider parses; models differ
mainly in how much they were trained on a given format. Text-based tool use predates native function
calling (the ReAct pattern, Yao et al., 2022). The risk is mixing up the protocol with the Model. Using
the same protocol inside a comparison removes that, and the gpt-4.1-mini control measures the effect.

**Limits on what can be claimed:** results on `text` describe "Model X as a tool-using agent under
protocol P", not Model X's native agentic ability.

**Rejected:**
- Native only: the comparison would include one family only.
- Text for every Model: wastes a real capability and makes the protocol impossible to study.
- Lenient parsing: a hidden choice that helps weaker Models.

**Update 2026-12-07 (#24): the `text` protocol, version 1, as built.** Since Phi was dropped, it serves
only the gpt-4.1-mini `native` vs `text` calibration Experiment.

- **The block is XML-tagged JSON:** `<tool_call>` + `{"name": ..., "arguments": {...}}` + `</tool_call>`.
  *Why:* the closing tag is an unambiguous stop sequence, and tagged JSON is the format open models
  were trained on. A fenced code block was rejected: its closing fence collides with other fenced text.
- **The format example names no real Tool or move** (`tool_name`, `argument_name`), so the prompt does not
  suggest an opening move.
- **Text before the block is allowed; text after it is cut off** (and logged, and kept in the raw
  response). Of two blocks only the first runs.
- **A reply without a finished block is not a Malformed tool call** (the owner's choice; ADR-0007
  amendment). It is a wasted model call answered with the reminder, as under `native`, so the two
  protocols run under the same Turn budget rules. The issue had listed "no tool call" as a malformation;
  counting it would have made `text` stricter and confounded the protocol effect.
- **Malformed reasons are stored as text only**, one fixed wording per kind (unparseable, unknown Tool,
  bad arguments), with no new column. *Why:* the wordings are versioned with the parser, so the kind can be
  read from the text; a column would have doubled the change for a low-priority Experiment.

**Update 2026-12-10 (#139): how the model-access check probes `text`.** Proposed by Claude while building
it; confirmed by the owner on 2026-12-10, before the first run.

- **One request per Model, and it answers one question:** does the deployment accept a `text` request, stop
  sequence included? Whether the reply held a well-formed block is recorded too, but one reply is an
  observation, not a rate. It does not replace the check on 20 positions above.
- **The protocol's parts are the Agent loop's own code** (instructions, stop sequence, parser). *Why:* a copy
  could be accepted while the real request is rejected.
- **The rest is fixed and short:** a one-sentence system prompt and a Turn message for the start position.
  *Why:* a seeded Harness version would tie the check to content that has nothing to do with acceptance.
- **The output limit is the check's own** (300 tokens, 4000 for a reasoning Model), not a Turn's 8000. *Why:*
  it bounds the cost. The finish reason is printed when there is no block, so a reply cut off by this
  limit is not mistaken for a Model that ignores the protocol.
- **Rejected:** sending temperature and reasoning effort as a Harness version would. A rejection could then
  have several causes, and those settings are not part of the protocol.

## 4. Tiers and the model lineup

**Question:** What makes Models "the same tier" in a way that survives a thesis defence?

**Decision:** A **Tier** is defined by **reasoning mode** among each family's cost-efficient Models that
the subscription can use:

- **Tier 1** (non-reasoning): gpt-4.1-mini (OpenAI), Llama-3.3-70B (Meta).
- **Tier 2** (reasoning): gpt-oss-120b (OpenAI, open-weight).

**Revision (2026-12-03, after the model-access check, #15).** The interview lineup was:

- Tier 1: gpt-4.1-mini, Phi-4, Llama-3.3-70B;
- Tier 2: o4-mini, gpt-oss-120b, Phi-4-reasoning.

Two changes followed:

- **o4-mini removed.** Azure retired it on 2026-11-19, before it could be deployed.
- **The Microsoft family (Phi-4, Phi-4-reasoning) dropped by the researcher.** Azure retires both on
  2027-01-17, and they accept tools only through the `text` protocol. Running their Experiments
  would have meant building that protocol and its gate first, then finishing all Phi Games within
  about six weeks. A partial Microsoft dataset cut off by retirement would weaken the comparison more
  than leaving the family out.

As a result, Tier 1 compares two families. Tier 2 has a single Model, so it cannot answer RQ1 within the
Tier. gpt-oss-120b remains useful for RQ2 (Harness variations) and as a reasoning reference next to
Tier 1, reported as such.

Differences in cost inside a Tier are stated openly. Results are reported as move quality against cost
per move. The full lineup, quotas and exclusions are in [`experiments.md`](experiments.md).

**Why:** Each other definition fails on its own.

| Definition | Why it fails |
| --- | --- |
| Price band | Prices of plausible candidates differ about 10×. |
| Parameter count | OpenAI does not publish it. |
| Vendor naming ("mini") | Marketing, not a property. |
| Measured capability | Circular if taken from our own results, unstable if taken from external leaderboards. |

Reasoning mode is objective and checkable, because the API reports reasoning tokens. It is also the
largest confound in chess: a reasoning Model spends thousands of hidden tokens per move. Mixing
reasoning and non-reasoning Models in one Tier would mostly measure that difference.

**Constraints that shaped the lineup (checked 2026-12-03):** DeepSeek, Grok, Kimi and Mistral-Large
have zero quota in every allowed region checked. Mistral's tool-capable small Models are Marketplace
offers, which student subscriptions cannot buy. Claude on Foundry excludes student subscriptions.

## 5. What an Agent sees and remembers

**Question:** Does an Agent keep one conversation for the whole Game, or start fresh each Turn? What
does each Turn tell it?

**Decision:**

- Every Turn starts a **fresh conversation**: the system prompt plus a **Turn message**. Tool calls
  accumulate within the Turn and are discarded after it.
- Memory across Turns exists only through an optional `write_note` Tool. The Agent may leave a short
  **Note** (proposed limit: 500 characters) that appears in its next Turn message. Including or
  excluding that tool makes memory an experiment variable.
- The Turn message template is part of the Harness version. By default it contains:
  - the position as FEN;
  - the side to move;
  - the move number;
  - the opponent's last move in SAN;
  - in `text` mode, the tool descriptions.
- A board diagram, the legal moves and the Game history are **not** in the default Turn message. They
  are available only through Tools.

See [ADR-0008](../adr/0008-fresh-conversation-per-turn.md).

**Update 2026-12-07 (#23): how a Note lives.**

- **A Note lasts one Turn.** It is shown in the same Agent's next Turn message only. To carry it further
  the Agent must write it again. If it writes several in one Turn, the last one counts. *Why:* the issue's
  wording ("its next Turn message") taken literally, and it keeps memory a deliberate act we can count:
  every Note in a Turn message was written in the Turn just before it, so "how often does the Agent keep
  its plan alive" is directly measurable. A Note that persists until replaced would blur that. It would
  also show stale plans the Agent never chose to repeat.
- **Shown at the end of the Turn message**, after a blank line, under `Your note from your previous turn:`.
  Turns without a Note get exactly the template, so Harness versions without `+memory` are unchanged.
  *Why:* the Turn message template is part of the Harness version and is never edited. A fixed wording
  owned by the `+memory` layer works with every template and is versioned with the layer.
- **500 characters, cut and flagged.** Longer text is cut to its first 500 characters. The tool result says
  so, and the Turn stores `note_truncated`. *Why:* the Agent should learn the limit from the result rather
  than lose its Note silently, and analysis can count how often Models overrun it.

**Why:**

- **Bounded and comparable cost.** Tokens per Turn stay bounded and do not grow with Game length, so
  early and late moves are comparable and cost grows linearly.
- **Fits the smallest model.** It fits Phi-4's 16K context.
- **Turns are independent.** Any position can be replayed or re-run alone.
- **Tool use means something.** Leaving derived information out of the Turn message makes gathering it
  a choice the Agent makes, which is what tool-use patterns measure.
- **A no-tools baseline still works.** Because the FEN is always given, an Agent with only
  `submit_move` can still play.

**Rejected:**

- One conversation per Game: quadratic cost, Phi-4 runs out of context around move 15–20, and the
  context length confounds comparisons.
- A rich default Turn message: tools become redundant and there is no tool use to study.

## 6. Tools and the giveaway rule

**Question:** Which Tools exist, how do we stop a Tool from giving away the answer, and are Tool sets an
experiment variable?

**Decision:**

- **Giveaway rule:** a Tool's output must be computable from the rules of chess and the current Game
  alone. Nothing comes from engine search or evaluation, and nothing from game databases with results
  or win rates.
- Tools are grouped in layers:

  | Layer | Tools |
  | --- | --- |
  | Core | `submit_move` |
  | Observe | board, legal moves, history, game state |
  | Calculate | `try_move` (the position after a move and the opponent's legal replies) and `get_square_info` (attackers and defenders) |
  | Memory | `write_note` |
  | Knowledge | `lookup_opening` (a fixed published opening book) |

  Knowledge is a partial giveaway in the opening, so it is a separate layer that is never mixed in
  silently.
- **Tool sets** are named, versioned bundles that form a ladder: `bare`, then `observe`, then
  `calculate`. `+memory` and `+book` can be added to any of them. Each Harness version names one Tool
  set, which makes tool availability a controlled experiment variable for RQ2.

The catalogue is in [`experiments.md`](experiments.md). See
[ADR-0009](../adr/0009-tools-never-expose-engine-judgement.md).

**Update 2026-12-07 (#22): how the Observe and Calculate Tools talk to the Model.**

- **Plain labelled text, not JSON.** Every result is short text with labelled lines (`In check: no`,
  `Castling rights: White O-O and O-O-O; Black none`); `get_board` is a labelled diagram. Moves are SAN,
  sorted, comma-separated. *Why:* the Models read prose and SAN natively; JSON costs more tokens and adds
  quoting the Model might copy into `submit_move`. The text is part of the Tool set version and pinned.
- **Looking is free.** A `try_move` with an illegal move, or a square that is not a square, is a valid call
  that explains itself; it is never an Illegal move attempt. *Why:* nothing was submitted, and the same
  information is available from `get_legal_moves` anyway; the model-call limit still bounds the Turn.
- **Pins and en passant are made explicit** in `get_square_info`: a pinned piece is still listed (it
  attacks the square geometrically) but marked `(pinned to its king)`, and a pawn that can take en passant
  is listed as an attacker. *Why:* these are exactly the cases where "who attacks this square" by geometry
  differs from what can legally capture; both are rules facts, not judgement, so the giveaway rule holds.
- **Standalone mode serves one fixed position** (FEN plus moves, so history and repetitions are real);
  `submit_move` only reports whether the move would be accepted. *Why:* it exists so an external MCP
  client can inspect the Tools, not to play Games outside the platform.

**Update 2026-12-07 (#23): the opening book.**

- **The book is the Lichess chess-openings dataset** (CC0), vendored unchanged at commit `48a8c0e`
  ([ADR-0025](../adr/0025-the-opening-book-is-the-lichess-openings-dataset.md)). *Why:* it is published,
  citable (Zenodo), versioned by commit and freely licensed. It holds only names and moves, so it stays
  within ADR-0009's single exception. Polyglot books were rejected: they have no names, and their move
  weights come from game results, which the giveaway rule forbids.

**Update 2026-12-08 (#147): the Tools tell the Agent the ending the Game applies.**

- **One rule for "is the Game over".** `try_move` and `get_game_state` use `game_outcome`, the domain
  function that ends the Game, so a threefold repetition or the fifty-move point reads `Status:
  threefold repetition. The game is drawn.` and not "`<side>` to move". The Referee's search uses the same
  function. *Why:* version 1 used python-chess's automatic endings only, so the Agent was told to play on
  in positions where KingsTurn ends the Game. Any finding about how Agents handle repetitions would have
  been measured against wrong information. The fix is a new Tool set version (`observe` and `calculate`
  v2, [`experiments.md`](experiments.md)), so Games under v1 and v2 are not pooled without checking them
  with `scripts/find_unannounced_draws.py`.
- **`get_game_state` adds the status line only when the Game is over.** *Why:* the eight version 1 lines
  stay byte-for-byte the same in every playable position, so the change touches only the positions that
  were wrong. In a played Game this line never shows, because the Turn does not start once the Game is
  over.
- **`try_move` still lists the legal replies after a claimable draw.** *Why:* the line reports the rules
  of chess for that position; the status line above it already says the Game ends there.
- *Rejected:* a separate "a draw can be claimed" wording. Agents cannot claim draws; the Game claims it
  for them at once, so for the Agent the position is simply drawn. Also rejected: changing the Game to
  end only on fivefold and the 75-move rule, which would have made Games far longer for no research gain.
- **"In book" means on any book line**, compared by position (EPD), so transpositions count. The answer is
  the opening's name and every book move from the position. *Why:* this is what a human gets from an
  opening reference, and it is fully determined by the book file, so the result text is reproducible.
- **Named after the last named position** when the position lies inside a line but no line ends there.
  *Why:* the Agent is still in that opening. "No name" would wrongly suggest it had left the book.

**Why:**

- **Without the rule, the thesis measures Stockfish.** If an Agent can call an engine, the experiment
  measures how well the Model relays engine output, not how it plays.
- **Look-ahead stays the Agent's own work.** The Calculate tools let an Agent look ahead by hand. It
  still has to choose what to examine and how to judge it, so it does its own thinking.
- **The ladder makes the results readable.** Each step adds one layer, so a result such as "the step
  from `observe` to `calculate` helps Phi-4 more than gpt-4.1-mini" means exactly one thing.

**Rejected:**

- Engine tools as an upper-bound control.
- Free-form tool lists for each Harness (reversed on 2026-12-10, see §25).
- An opening book hidden inside the Observe layer.

## 7. Turn budget and failures

**Question:** What limits a Turn, and what happens when an Agent fails?

**Decision:**

- Every Harness version carries a **Turn budget**. Defaults:
  - 15 model calls per Turn;
  - 8K output tokens per call for non-reasoning Models and 16K for reasoning Models (hidden reasoning
    included);
  - 5 Illegal move attempts per Turn (3 until 2026-12-06, see the update below);
  - 3 Malformed tool calls per Turn;
  - 500-character Notes.
- An illegal `submit_move` is answered with the reason, and the Agent may try again. The reason is
  specific: no piece of the Agent's own on the origin square; that piece cannot move there; the path is
  blocked; the move would leave the king in check; the move is ambiguous; the move cannot be read.
- Every Illegal move attempt is stored with its **kind**: the reason above, plus "repeats a move
  already played". The kind is worked out when the move is rejected, not reconstructed later.
- A SAN move whose capture (`x`) or check (`+`/`#`) sign contradicts the board is played as the move
  it names, and a **Notation mismatch** is recorded on that tool call. An omitted sign is not a
  mismatch.
- A move that cannot be read as SAN or UCI is an Illegal move attempt. A Malformed tool call means
  breaking the Tool-call protocol itself.
- Exceeding a limit is a **Forfeit**, and a Forfeit loses the Game.
- There are no wall-clock limits.
- Provider failures are retried, never charged to the Agent, and logged as infrastructure events.
  A failure that persists, or an internal error in KingsTurn itself, aborts the Game without a
  result (ADR-0016, amended in #54). A Turn that was already decided stands: the accepted move (#58) or
  the Forfeit (#370). The Agent has done its part, and a lost Game must not disappear from the results
  because of a fault that came after it.

See [ADR-0010](../adr/0010-forfeited-turn-loses-the-game.md).

**Why:**

- **Fairness.** Every Agent in a comparison runs under the same limits.
- **Clean measures.** Losing the Game on a Forfeit keeps game results and move-quality measures free of
  substitute random moves.
- **Time limits would measure the quota.** Phi-4 and Llama run at 20K tokens/min against 5,000K for
  gpt-oss, so a time limit would penalise quota and provider load rather than the Model.

**Why Models make illegal moves at all:** a language model does not hold a board. It reconstructs the
position from text every Turn. Typical failures:

- losing track of pieces;
- sliding through blocking pieces;
- ignoring check and pins;
- castling or capturing en passant without the right;
- replaying a familiar opening move that is impossible in this position;
- notation slips.

**Illegal moves as a research target:** reducing Illegal move attempts is an explicit goal of Harness
refinement. The levers are:

- prompts that ask the Agent to verify its move;
- Tools that make checking possible (`get_legal_moves`, `try_move`);
- more informative rejection messages.

The illegal-move rate along the Tool-set ladder shows whether Agents use the means they have to check
their own moves.

**Rejected:**

- Substituting a random legal move on forfeit.
- Time controls.
- A per-Game allowance of 5 failures. This was briefly considered; the researcher kept the per-Turn
  limits once it was clear that a single illegal attempt does not end the Turn.
- Strict notation (a wrong `x`/`+` counts as an Illegal move attempt): it would forfeit Games over
  notation slips. Lenient notation without a record: it silently loses a sign that the Agent misread
  the board, which is hidden leniency of the kind ADR-0007 rejects.
- Classifying Illegal move attempts only in `analysis/`: the move reader already knows why it rejects
  a move, so the same logic would live in two places.
- Removing the Illegal-move limit: chess would decide every Game, but a hopeless Agent could spend up
  to 15 calls on every Turn.

**Update 2026-12-06, after the first real Game (#69):** the first gpt-4.1-mini self-play Game ended
**by Forfeit** on ply 62, with 17 Illegal move attempts in 31 moves. It was not decided over the board.
The rejections also gave no reason: 15 of 17 said only "is not a legal move in this position", although
this section and the system prompt promise one. In triage the researcher decided:

1. **The rejection reason is fixed now and noted in `experiments.md`** (#76). It is not versioned,
   because no Experiment Game exists yet. The #69 Game counts as pre-baseline.
2. **Notation mismatches are accepted but recorded** (#77). The move is played, and the wrong sign is
   kept as data on how the Agent reads the board.
3. **The kind of each Illegal move attempt is stored when the move is played** (#79).
4. **The default Illegal-move limit is raised from 3 to 5 per Turn now.** Three attempts measured
   format compliance as much as chess. A reasoned rejection (decision 1) needs room to be acted on.
   An attempt costs one model call, so the 15-call cap still bounds a Turn's cost. This was decided
   before collecting more data, on purpose: the limit should be settled before any Experiment Game,
   and the stored kinds (decision 3) will show whether 5 is still too tight. Harness versions are
   immutable (ADR-0006), and `native-bare-v1`'s system prompt says "Three illegal moves", so the new
   limit ships as a new Harness version, `native-bare-v2`.

   **Where `native-bare-v2` goes (#81, 2026-12-06):** its Agents are in a **new Experiment**, "Slice 1:
   native-bare-v2 baseline", not the existing Slice 1 Experiment. ADR-0006 and §2 allow several Harness
   versions in one Experiment, but that is meant for deliberate head-to-head comparison of variants. Here
   v2 is the new default and the baseline; the v1 Games (the #69 Game, 17 Illegal move attempts) are
   pre-baseline. Ratings and metrics are computed per Experiment over all its Games, so putting v2 Agents in
   the v1 Experiment would pool them with data we decided not to count. A separate Experiment keeps both
   clean, and lets seeding an existing database insert only new rows instead of changing the membership of an
   Experiment that already has Games. If v1 vs v2 is ever wanted head-to-head, it is a new Experiment with
   both.

**Update 2026-12-07, a Game its last Move ended (#119):** a worker that dies after storing the Move that
ends a Game by the rules, and before closing it, leaves a Game the rules have already decided. The start-up
sweep now finishes such a Game with the result, termination and PGN the runner would write, the same
way a Forfeit is finished (#100). The reasoning is the same: the decision is the rules' (ADR-0010 for
Forfeits; the rules themselves here), and a Game decided on the board should not be recorded as aborted
just because the process died at the wrong moment. "Over by the rules" is exactly the check the runner
makes after each Move, so a swept Game and a normally finished Game cannot differ. Games already aborted
this way are not migrated (see `experiments.md`).

## 8. Variety between Games and colour assignment

**Question:** How do Games differ from each other, and who plays White?

**Decision:**

- **Temperature is 1.0 for every Model.** It is a Harness setting.
- **Reasoning effort is `medium`** wherever it can be set (o4-mini, gpt-oss-120b).
- A seed is sent where the API accepts one and always recorded.
- **Starting positions** come from a fixed, published, versioned **Opening suite** of balanced
  positions a few moves deep. The standard initial position is one entry. Each Experiment uses one suite.
- Games are scheduled as **Game pairs**: two Games from the same position with colours swapped. White is
  decided by the pairing, never by hand.

**Why:**

- **Identical Games are one data point.** With no randomness, two Agents replay the same Game from the
  same position, and repeating it adds nothing.
- **Temperature 1.0 is the only fair common value.** o4-mini does not accept a temperature and is fixed
  at 1, so any other choice would treat the Tiers differently. Temperature can still be varied in
  Tier 1 Experiments as an RQ2 variable.
- **Pairs and a fixed suite are standard engine-testing practice:**
  - colour pairs cancel White's first-move advantage;
  - a fixed suite guarantees variety;
  - Experiments that share a suite are comparable.
- **Determinism is not available.** Azure does not guarantee reproducible outputs even with a seed, so
  reproducibility rests on storing the full trace, not on re-running.

**Rejected:**

- Always the standard position: Agents repeat favourite openings, which reduces variety.
- Temperature 0 where possible: impossible for o4-mini, so the treatment would be unequal.

**Implemented (2026-12-07, #26, ADR-0026):**

- **Opening suite `v1`:** the standard position plus eleven main lines of common openings, hand-picked
  and published in `experiments.md`. Its balance is still to be measured with the Referee.
- **Pairs and positions:** pair *i* of every pairing starts from position *i*, so all pairings of a
  round-robin meet the same positions in the same order.
- **One seed per Game, not per Experiment.** The two Games of a pair stay independent samples.
- **The seed goes only to Models known to accept it** (gpt-4.1-mini for now). A refused parameter would
  abort every Game of that Model, while a missing seed only costs reproducibility, which Azure does not
  guarantee anyway.

## 9. Budget and spending guards

**Question:** How many Games can $100 buy, and what stops the system from overspending?

**Decision:**

- **No fixed Game counts yet.** Cost per Turn is measured in the first working slice and the plan is
  re-estimated from real numbers.
- The target for comparison Experiments is **at least 10 Game pairs per pairing of Agents**, about 800
  scored moves per Agent. o4-mini is used sparingly.
- **Cost per Turn** is recorded from token counts and a versioned **Price table**.
- A **Spending cap** is set per Experiment, with an estimate shown before starting, and checked before
  each Game. A global cap applies to all model-token spend (proposed: $60).
- Tests and CI use a fake model. Development uses gpt-oss-120b.
- The researcher sets Azure budget alerts at 50%, 75% and 90% of the credit.

**Why:**

- **The cost estimate is uncertain.** At about ±2–3×, fixing Game counts now would be guesswork.
- **One model dominates cost.** A first estimate puts most Agents at $0.10–0.51 per Game side and
  o4-mini at about $2.16, so a full Tier 2 round-robin would exceed the budget on its own.
- **Overshoot is bounded.** Checking caps before each Game, never mid-Game, means no Game is cut off and
  the worst overshoot is one Game.
- **Costs stay correct after price changes.** Storing the Price table version with every cost lets past
  results be recomputed or explained if prices change.

**Implementation (2026-12-07, #27, ADR-0027):**

- **A refused Game holds the whole queue.** Games behind it wait too, so the queue order of §8 holds.
  The reason is shown in the status line. Skipping to other Experiments was rejected because it would
  reorder Game pairs.
- **The per-Game estimate is deliberately high.** An Agent that has played is estimated from its
  measured mean cost per Turn × 1.5. One that has not is estimated from a typical Turn: 3 model calls
  of 6,000 input tokens plus the Harness's output limit. Both use 60 Turns per side. The worst-case
  Turn budget was rejected because it would refuse almost every first Game under a $10 cap; "measured
  only" was rejected because it would need an override for every new Agent.
- **A Game whose Model has no price does not start.** Its spend would be invisible to the caps.
- **Each Experiment's cap is stored with it (default $10); the global cap is a setting (default $60).**
  The pre-start estimate is an API endpoint; a screen for it is not part of #27.

**Implementation (2026-12-09, #166, ADR-0031): a retried request never queues Games twice.**

- **The choice.** Queueing a Game or Game pairs takes an idempotency key, one per user action. A
  repeat with the same key queues nothing and gets the first answer; the same key with a different
  request is refused. The key is stored with the queued Games in one transaction and kept for good.
- **Why it matters for the thesis.** A duplicated batch would spend credit twice and would also
  change the design of an Experiment: a pairing would get more Game pairs than planned, and the
  extra Games would sit in the queue order of §8. With the key, the number of Games per pairing is
  exactly what was asked, even when the network or the user retries.
- **Rejected:** deduplicating identical requests without a key (queueing "one more pair" twice on
  purpose is legitimate); keys that expire (a purge job and a rule to explain, for a table that stays
  tiny).

**Open infrastructure risk:** PostgreSQL Flexible Server storage costs about $4.40/month even while the
server is stopped (32 GB minimum at $0.137/GB). That is about $50 over the credit's lifetime unless
Azure for Students free services cover it. To be checked in Cost Management. If it is charged, running
Experiments against local Postgres and keeping Azure for the deployed demo is the fallback (a follow-up
to ADR-0003).

## 10. The agent loop

**Question:** Should KingsTurn write its own agent loop or use a framework, and how do Tools reach it?

**Decision:**

- KingsTurn has **its own Agent loop**, behind a provider-agnostic `ModelClient` port.
- Tools are written once and served by an in-process **KingsTurn MCP server**, which the loop uses as
  an MCP client. The server's tool list is turned into native function definitions or text
  descriptions, depending on the protocol.
- One Foundry adapter is expected to serve every Model.
- The raw request and response of every model call is stored in the Turn trace.

See [ADR-0012](../adr/0012-own-agent-loop-with-in-process-mcp-tools.md).

**Why:**

- **Frameworks don't support the `text` protocol.** Microsoft Agent Framework, LangGraph and the OpenAI
  Agents SDK all assume native function calling, and the `text` protocol (§3) is needed for half the
  lineup.
- **The Turn rules are custom.** Turn budgets, Forfeits, Notes and the single tool-call block would mean
  fighting a framework's own loop.
- **Frameworks can change what the Model sees.** Some add instructions or reformat messages, which
  silently changes the experiment.
- **The loop must be describable.** A small loop that we own can be described exactly in the thesis.
  Fast-moving framework versions cannot.
- **MCP stays.** It keeps the premise "Agents use MCP tools" literally true, and lets other MCP clients
  reuse the tools.

**Rejected:** the three frameworks above; plain function calls without MCP.

## 11. Move quality and the Referee

**Question:** What exactly is a blunder, a good move and a great move, and how is Stockfish set up?

**Decision:**

- Moves are classified by the loss in **Winning chances** (Δ) they cause. The conversion and the
  thresholds follow Lichess's open-source method:
  - **Blunder**: Δ ≥ 0.30;
  - **Mistake**: 0.20 ≤ Δ < 0.30;
  - **Inaccuracy**: 0.10 ≤ Δ < 0.20.
- KingsTurn adds its own classes, stated openly as its own:
  - **Good**: Δ < 0.10;
  - **Best**: the Referee's top move;
  - **Great**: a Best move that is the only move keeping the position, where every other legal move
    loses ≥ 0.20.
- Accuracy and average centipawn loss are also reported, for comparison with the literature.
- **Referee settings:**
  - a pinned Stockfish version;
  - 1 thread;
  - a fixed node count (no time limit);
  - a fixed hash size;
  - MultiPV 2.
- Evaluation runs after the Game. Settings and definitions are versioned in
  [`experiments.md`](experiments.md).

**Why:**

- **Proprietary labels can't be reproduced.** chess.com's move labels are undocumented, so a thesis
  cannot cite or reproduce them. Lichess's formulas are published in its source code.
- **Raw centipawns mislead.** Losing 200 centipawns at +900 changes nothing, while losing 200 at 0.0
  can decide the Game. Winning chances capture that difference.
- **Fixed nodes on one thread are deterministic.** They give the same Evaluation on any machine. A time
  limit depends on hardware.
- **Offline evaluation is cheap and repeatable.** It costs no tokens and can be repeated with better
  settings without replaying Games.

**Rejected:** chess.com-style labels; raw centipawn thresholds; time-limited engine analysis; evaluating
during the Game.

**Update 2026-12-07, implementing the Referee (#125):**

- **The top move is always Best or Great.** The class of a Move that equals the Referee's top move is
  decided by which move was played, not by its Δ. Why: the next position's search can disagree with the
  search before it, and calling the Engine's own first choice an Inaccuracy would measure the Engine's
  noise, not the Agent. Rejected: letting Δ win.
- **The worker evaluates, the API re-evaluates.** Every finished Game is evaluated with Referee settings
  v1 by the worker right after it finishes; `POST /api/games/{id}/evaluations` adds a set with other
  settings. Why: every Game has Evaluations without a manual step, and better settings can be applied
  later. Rejected: evaluating only on request.
- **Settings v1:** Stockfish 15.1 (Debian's pinned package, ADR-0023), 1 thread, 1,000,000 nodes, 64 MB
  hash cleared before each position, MultiPV 2.
- **Two stated differences from Lichess** are kept from the 2026-12-03 design: mate is W = ±1 (Lichess:
  ±1000 cp), and game Accuracy is the plain mean of per-move Accuracy (Lichess: a blend of a
  volatility-weighted and a harmonic mean). The per-move values are stored, so Lichess's aggregate can be
  recomputed in analysis. Details in `experiments.md`, "How v1 is applied".
- **The work was split** into the backend (#125) and the viewer (#126), one PR each.

## 12. Ratings

**Question:** How are Ratings calculated?

**Decision:**

- **Bradley–Terry**, fitted to all Games of an Experiment at once. Draws count as half a win and a
  Forfeit counts as a loss.
- Shown on the Elo scale, anchored so the Experiment's average Agent is 1500.
- **95% confidence intervals** from bootstrap resampling of Game pairs.
- Marked provisional below 10 Games.
- Ratings are local to one Experiment.

**Why:**

- **Elo depends on order.** Game-by-game Elo gives different ratings for the same Games played in a
  different order, which is hard to defend with small samples.
- **Glicko-2 has the same flaw.** It is also sequential, and it is tuned for human rating periods.
- **Bradley–Terry is order-free and recognised.** It uses all Games at once, it is the model behind
  LMArena's leaderboard, and it matches the methods of chess-engine testing (BayesElo, Ordo).
- **Resampling Game pairs keeps colour balance.** Each resample stays balanced between White and Black.
- **Ratings stay local.** Different Experiments have different Agent pools (ADR-0006), so their Ratings
  cannot be compared.

**Rejected:** Elo; Glicko-2.

**Update 2026-12-09, implementing Ratings (#31):**

- **A virtual draw keeps every Rating finite.** Each Agent also draws one virtual Game with a fixed
  reference Agent. An Agent that lost (or won) every Game would otherwise have a maximum-likelihood
  Rating of −∞ (or +∞). The prior pulls small samples a little towards the middle, and its weight
  shrinks as Games accumulate. This is the prior BayesElo and LMArena-style fits use. The fit is
  the exact maximum of the likelihood with the virtual Games. The Ratings are then shifted so their
  mean is 1500, which moves the reference with them and changes no difference between Agents.
  *Rejected:* a Gaussian prior (MAP), whose width is one more number to justify; clamping the MLE
  to a floor, which is arbitrary and leaves the interval meaningless at the floor; and tying the
  virtual opponent to the moving average Agent. That last one was tried and dropped: it has no
  clean likelihood, and a three-Agent test showed its fixed point is not a maximum of anything (an
  expected score of 3.9935 against an actual 4).
- **Newton's method finds the maximum.** Zermelo's/Hunter's MM iteration and Newman's (2023)
  converge only slowly in the direction the virtual Games alone pin down (the overall scale). With
  at most 16 Agents the Newton system is small, so a few steps reach 10⁻¹⁰, with step halving as a
  guard.
- **Game pairs for the bootstrap are matched by seats.** Games carry no pair id. A finished Game
  pairs with the earliest unpaired finished Game between the same two Agents, from the same
  starting position, with the colours swapped. A Game whose partner was aborted or is unplayed is a
  unit of its own. *Rejected:* a stored pair id, which needs a migration and a fallback for older
  Games anyway.
- **The bootstrap draws 1,000 resamples with a fixed seed**, so the same Games always give the same
  interval. It takes the 2.5th and 97.5th percentiles of each Agent's refitted Rating. On the
  slowest case (16 Agents, 960 Games) this takes about 3.5 s, well under a second for the planned
  Experiments of 2–4 Agents.

## 13. Repository visibility

**Question:** How does the project keep its CI/CD running when the private repository runs out of
GitHub Actions minutes?

**Decision:** Make the repository public (ADR-0028, #177). GitHub-hosted runners are free and
unlimited for public repositories, so CI, CD and the issue-graph workflow stay as they are.

**Why:**

- **The quota was nearly used up.** By 2026-12-08, 1,800 of the 2,000 monthly minutes were gone, with
  25 days left. The issue-graph schedule alone bills about 1,440 minutes a month, because every job
  counts as at least a full minute.
- **The workflow depends on Actions.** PRs are merged only on green checks, and every push to `main`
  deploys.
- **Nothing secret is in the repository.** A scan of the full history found only the documented
  development and CI placeholders, and Azure signs in through OIDC.
- **Openness helps a thesis.** Reviewers and the mentor can read the code, docs and history directly.

**Rejected:** staying private and trimming workflows (less coverage, constant budget watching); a
self-hosted runner on the owner's PC (runs only while the PC is on); paying for extra minutes.

## 14. Length limits on Harness content

**Question:** How long may a Harness version's prompts and Change note be, and how many Agents may
one queueing request name?

**Decision:** Fixed character limits at the API boundary (#152): system prompt 16,000, Turn message
template 4,000, no-tool-call reminder 1,000, Change note 2,000 (stripped, and not blank), and 16
Agents per queueing request. Longer input is refused with a `validation_failed` naming the field.
The form reads the same limits from the generated API contract. The values and their reasons are in
[`experiments.md`](experiments.md).

**Why:**

- **The limits are part of the experimental setup.** They bound what a Harness version can contain,
  so they are recorded with the Harness data, not left as an implementation detail.
- **They are generous by design.** Each is 10 to 45 times the longest seeded value. A Harness
  experiment, such as a system prompt with strategy guidance and examples, should not hit a limit;
  only a mistake, such as a pasted file, should.
- **Characters, not tokens.** A token limit depends on each Model's tokenizer. Characters are checked
  the same way for every Model, and 16,000 characters is about 4,000 tokens for the lineup's
  English-text tokenizers.
- **The Turn message template gets the tighter limit.** It is sent with every model call, so its
  length multiplies through a Game's cost far more than the system prompt's does.
- **A blank Change note is a request error.** The rule is now checked where the request is read, so
  the client gets the field name, the same as for every other field rule.

**Rejected:** no limits (a pasted file could become a Harness version and make every model call
fail or cost a lot); limits in tokens (they would differ by Model and need a tokenizer per
Provider); a database column limit only (the error would arrive late and without a field name).

## 15. How the Python code applies the module and dataclass rules

**Question:** Should the backend's callers import from package entry points (ARCH-1), and should its
internal dataclasses use `slots=True` (PY-5)? The 2026-12 audit found both rules broken repo-wide by
design and left them to the owner (#167).

**Decision:** Change the standard, not the code (ADR-0033). In Python the module is ARCH-1's unit:
callers use a module's public names, never its `_private` ones, and a test checks every module; a
package exists only to split one module, and then its `__init__.py` is the entry point. PY-5 asks
for `frozen=True` on value objects and `slots=True` only on mutable dataclasses (two today, given
`slots=True` with this decision).

**Why:**

- **The rules' purpose already holds.** Layer boundaries are enforced by the dependency-rule test's
  allow-lists, and frozen dataclasses already refuse a misspelt assignment.
- **Re-export barrels would cost clarity.** They invite import cycles, give each name two paths, and
  hide which module a rule lives in, which the thesis cites by module.
- **`slots` everywhere buys nothing measurable** at a few hundred objects per Game, and it breaks
  zero-argument `super()` and `cached_property`. On a mutable record it does catch a misspelt field,
  so it is kept there.
- **A MUST rule the code breaks on purpose teaches readers to skip MUST rules.**

**Rejected:** a refactor to package entry points; `slots=True` on all 75 dataclasses; leaving the
rules and the code in disagreement.

## 16. Where the Model lineup lives

**Question:** The Models screen (#29) needs the Lineup from the API: each Model's family, Tier,
reasoning mode, Tool-call protocols, model-access check result and price. Until now the Lineup was a
list inside the model-access check script, the prices were in the domain Price table, and the check
results were only in `experiments.md`. Where should the API read them from?

**Decision:** A domain constant, `LINEUP` in `domain/lineup.py`. Each entry names the Foundry
deployment, its family, whether it reasons, its Tool-call protocols, and the result of the last
model-access check with the date of the run. The Tier is derived from the reasoning mode, as the
glossary defines it. `GET /api/models` joins the Lineup with the current Price table. The
model-access check reads the same constant. A new check run that changes a result updates this file
and `experiments.md` together.

**Why:**

- **The Lineup changes only by a decision.** A Model joins or leaves when the researcher decides
  it, and that is recorded in `experiments.md`. A code change reviewed in a PR is the right record
  for it, like the Price table and the Opening suite.
- **One list, not three.** The check script, the API and the screen now read the same entries, so a
  Model cannot be checked under one name and shown under another.
- **The check stays a deliberate, manual act.** It spends real tokens and is run by hand, so its
  results are written down rather than produced on every request.
- **No database is needed.** The screen works before migrations run, and the data needs no
  migration.

**Rejected:** a `models` table filled by the seed and by a `check --save` option (a migration, a
repository and a port for three rows that change only by decision); calling the check on page load
(costs tokens and minutes on every visit); a list written into the frontend (it would drift from
the backend, the rule #143 also follows).

## 17. How Experiments are created, and where they stand

**Question:** The Experiments screens (#30) create Experiments from the UI. Until now the seed made
every Experiment and its Agents. How are the Agents of a new Experiment made, what does the list
show as an Experiment's status, and what does the pre-start estimate on the create form estimate?

**Decision:**

- **Agents are made when an Experiment is created**, never on a screen of their own. The researcher
  picks Model × Harness version pairs. For each pair the API reuses the Agent that already plays it,
  or creates exactly one, named `<model> · <harness version name>` (the seed's naming). The
  creation is one transaction: a refused Experiment leaves no Agent behind.
- **Experiment status** is derived from the Experiment's Games, never stored: `new` (no Game yet),
  `active` (a Game is queued or running), `idle` (Games played, none waiting). There is no "done":
  more Game pairs can always be queued.
- **The create form's pre-start estimate** is the estimate of a round-robin of N Game pairs per
  pairing among the chosen Agents (N defaults to 1), against the Experiment's cap and the global
  cap. It is computed by the same Spending guard as the queue's estimate, with the Agents the
  Experiment would reuse, so it gives the same numbers before and after the Experiment is created.
  Nothing is stored for it.

**Why:**

- **One Agent per pair keeps an Agent's Games together** across Experiments. Ratings stay per
  Experiment anyway (§12), and an Agent that has played already has a measured cost per Turn, which
  makes the estimate sharper.
- **A derived status cannot go stale.** The Games already say whether anything is waiting.
- **The researcher sees the cost before committing to it.** The cap is chosen on the same form, so
  the estimate is most useful there; queueing more later shows the same estimate again.

**Rejected:** an Agents screen (an extra step with no decision in it: an Agent *is* its pair); a new
Agent per Experiment (scatters one configuration's Games); a stored status column (could disagree
with the Games); an estimate only on the queue form (the cap would be set before the cost is seen);
creating the Experiment and queueing its first round-robin in one step (queueing spends money and
stays a separate, explicit act).

## 18. What the leaderboard counts

**Question:** The Results tab (#31) shows a leaderboard, a head-to-head matrix and the move-class
distribution (product design §5, views 1–3). Which Games and which Evaluations feed them, and how is
each rate defined?

**Decision:**

- **Only finished Games count.** An Aborted Game has no result and is not counted in Experiment
  results (ADR-0016). Its Turns are not counted in the rates either, so every number on the
  leaderboard comes from the same set of Games.
- **Move quality comes from each Game's oldest Evaluation set**, the one the worker made with
  Referee settings v1. Every Game of an Experiment is then judged under the same settings, even
  after some Games were re-evaluated with others. A Game without an Evaluation set is left out of
  the quality metrics only.
- **The rates:**
  - Blunders per 100 judged Moves;
  - Illegal move attempts and Malformed tool calls per 100 Turns;
  - tool calls per Turn, with skipped calls left out (they reached no Tool);
  - cost per Move: the Agent's model-call cost over its Moves, unknown if any call has no price;
  - latency per Turn: the sum of a Turn's model-call latencies, averaged.

  A rate with nothing to divide by is shown as a dash, never as 0.
- **Forfeits** counts the Games an Agent lost by a Forfeit.
- **Results are computed on request**, never stored. The leaderboard is ordered by Rating. The
  Rating fit is cached for unchanged Games, so re-reading the tab while nothing has finished costs
  no bootstrap. The tab re-reads every 10 s while the Experiment is `active`, and while a finished
  Game still awaits its Evaluation set (`games_awaiting_evaluation`). The worker stores that set
  just after the Game ends, when the Experiment may already be `idle`.
- **Sorting puts the better end first:** the first click on a loss, error, cost or latency column
  shows the lowest value on top.

**Why:**

- **One set of Games for every column.** A cost or error rate that included Aborted Games would
  describe different Games from the Rating beside it.
- **One Referee setting per Experiment.** Mixing settings would make Accuracy differences partly an
  artefact of the Engine search.
- **Skipped calls are not the Agent's tool use.** They were never run.
- **Computing on request cannot go stale.** A new Game or Evaluation set changes the results at once,
  and at thesis scale (tens of Games) the request stays fast.

**Rejected:** the newest Evaluation set (mixes Referee settings within an Experiment); counting
Aborted Games' Turns in the rates; storing results (would need invalidation on every Game and
Evaluation set).

## 19. The remaining Results views: phases, tool use, move numbers, export

**Status:** proposed by Claude while building #32 and confirmed by the owner on 2026-12-09, choosing
each as built over the alternatives below: the material rule with the opening to move 10 (not move
15, Lichess's full divider or thirds of the Game); bands of 10 moves (not 5, single move numbers or
plies since the Game's start); and Malformed calls counted under the name the Model called (not
only the Harness's Tools, nor only valid calls).

**Question:** Product design §5, views 4–8, needs definitions the leaderboard did not: what a game
phase is, how tool use and tool sequences are counted, what "move number" means for an Illegal move
attempt, and how a chart becomes a thesis figure.

**Decision:**

- **Game phase**, from the position before the Move alone (`domain/game_phases.py`):
  - **endgame:** at most 6 queens, rooks, bishops and knights left, both sides together (the
    material rule of Lichess's game divider);
  - **opening:** otherwise, up to and including move 10;
  - **middlegame:** everything else.

  Accuracy by phase is the mean Accuracy of the Agent's judged Moves in each phase, from the same
  Evaluation sets as the leaderboard (§18). A phase without a judged Move is a dash.
- **Tool use** counts every tool call but the skipped ones, by the name the Model called. Malformed
  calls count too, so a Tool the Harness does not offer can appear: that shows what the Model
  reached for. Per Turn, over all the Agent's Turns. Shown as a table with a one-hue tinted cell
  (kingsturn-ui: heatmaps are tables).
- **Tool sequences:** a Turn's tool-call names in order, skipped calls left out; a Turn without a
  call is the empty sequence. Each Agent's 5 most common, most Turns first, ties by name, with their
  share of its Turns. A Tool repeated in a row is written once with a count (`submit_move ×3`), but
  sequences are compared exactly.
- **Move number** of an Illegal move attempt: the full-move number of the position before the Turn
  (the FEN's sixth field). Games from the Opening suite start a few moves in, so this is the move
  number a chess reader sees, not "how long the Agent has been playing". The API serves the Turns
  and attempts per move number; the chart pools them in **bands of 10 moves** and plots attempts per
  100 Turns in each band, one line per Agent, at most four Agents plus "Other Agents".
- **Quality vs cost:** Accuracy against cost per move on a **log** axis. An Agent with no judged
  Move or no known, non-zero cost is named in a note, not plotted.
- **Chart export:** every chart downloads as SVG and PNG (twice the size), always in the light
  theme. The export replaces each colour variable by its value in the light `:root` block of
  `index.css`; it never reads the page's computed style, which follows the reader's theme. The
  title and legend are drawn into the file.
- **Chart colours:** the series tokens `--chart-1…4` are re-tuned to aqua, violet, yellow and magenta
  (the first chart with several series showed the old ones fail the colour-blind check), and the
  phases get a one-hue violet ramp (`--phase-*`). Both were checked with the dataviz skill's
  validator in both themes.

**Why:**

- **Phase by material and move number, not by Game length.** Fractions of a Game ("first third")
  would put move 20 of a short loss in the endgame. A material rule judges the position on the
  board, which is what makes endgames hard, and still works for Games starting from suite
  positions.
- **Malformed calls in tool use.** The research questions are about how Models use the Tools they
  are given. Calling a Tool that does not exist is part of that, and dropping it would hide it.
- **Bands of 10 moves.** Few Games reach move 40, so a single move number late in a Game often has
  one or two Turns, and its rate would swing between 0 and several hundred.
- **Log cost axis.** Tiers differ in price by orders of magnitude; on a linear axis every cheap
  Model would sit on the left edge.
- **Light-theme export from the stylesheet.** A figure must look the same whoever exports it.
  Reading the computed style would bake the exporter's theme into the thesis.

**Rejected:** phases by ply count alone, or thirds of each Game (wrong for Games from suite
positions and for early trades); the opening to move 15 (suite positions already start a few moves
in, but a longer opening would also swallow real middlegame play); bands of 5 moves or single move
numbers (too few Turns late in a Game); plies since the Game's start (not the move number a chess
reader sees); counting only the Harness's Tools or only valid calls (hides what the Model reached
for); Lichess's full divider (adds back-rank and "mixedness" rules that are hard to explain in
the thesis for little gain at this scale); a heatmap chart (the UI skill keeps matrices as tables);
one line per Agent with cycled colours (the dataviz skill forbids reusing a hue); exporting through
`foreignObject` of the HTML figure (renders differently across browsers and in Inkscape).

## 20. What the Spending screen and the Cost tab count

**Status:** proposed by Claude while building #33 and confirmed by the owner on 2026-12-09, choosing
each as built over the alternatives: Aborted Games counted (not finished Games only, which would
match the leaderboard, nor counted with their spend flagged apart); cost per Move unknown when a
model call had no price (not a lower bound from the priced calls); and the Spending screen
re-read on window focus only (not polled while a Game runs: the queue status line already shows
the running total, and the scale-to-zero API stays asleep).

**Question:** The researcher must always know where the credit went (product design §2): global
spend against the global cap, by Experiment and by Model, and for each Experiment its spend per
Agent, per Game and per Move. Which model calls count, which Games, and how is the cost per Move
defined?

**Decision:**

- **Every amount is a sum of the stored model calls' `cost_usd`,** the same sums the Spending caps
  check (ADR-0027) and the Game viewer shows. So the Experiment rows, the Model rows, the Agent
  rows and the Game rows each add up to the spend they break down, and the global spend equals the
  queue status line's.
- **Unpriced model calls add nothing and are counted apart** (`unpriced_model_calls`), per Model on
  the Spending screen and per Experiment on the Cost tab. The screens say how many there were.
- **Every Game counts, Aborted and running ones too.** Their Turns were paid for. This differs from
  the leaderboard (§18), which counts finished Games only because its columns describe results.
- **Cost per Move** is the spend over the Moves bought (Turns that ended in a Move), as on the
  leaderboard. It is unknown (a dash) with no Move, and when any model call had no price, since the
  spend is then incomplete and the rate would look cheaper than it was.
- **The Price table is named twice:** the version new model calls are priced with, and the versions
  the stored costs actually used, if any differ.
- **Order:** Experiments and Models most spent first; Agents in the Experiment's order; Games in
  play order, queued ones included with nothing spent.
- **Computed on request,** like the results: one SQL sum by Model, and one by Game and Agent that
  the application folds into the Agent rows, the Game rows and the total. A Turn's model calls are
  summed first, so a Turn counts once. The Cost tab comes from that one statement, so one snapshot,
  and its rows add up even while a Game is being played. (Two statements would not: under
  PostgreSQL's default isolation each statement sees its own snapshot, even in one transaction.)
  Nothing is stored.

**Why:**

- **The same sums everywhere mean the numbers can be checked against each other.** A breakdown that
  did not add up to the cap's spend would make the researcher doubt both.
- **Credit is spent on Aborted Games too.** Leaving them out would hide exactly the waste (Provider
  failures, orphaned Games) the screen exists to show.
- **A per-Move rate from incomplete sums would mislead** in the cheap direction, the one that matters
  for the Tier argument (§4).

**Rejected:** cost per Turn as the headline rate (a Forfeit's Turns buy no Move, and the leaderboard
and the quality-vs-cost scatter already use per Move); finished Games only (hides spend); summing
in the frontend from Game reads (one request per Game, and a second place for the money rule);
showing unpriced calls as $0 without a count (looks free).

## 21. What the Export bundle holds

**Status:** built in #34 (2026-12-09) from product design §8. The points that section left open are
decided here as built, and wait for the owner's confirmation.

**Question:** Product design §8 names the bundle's six files. Which Games go in, judged by which
Evaluation set, where do a Game's own facts (result, seed, times) live, and how is a figure kept
reproducible?

**Decision:**

- **Games that are over are exported in full, Aborted ones too;** queued and running Games are only
  listed. Every row carries `game_status`, so an analysis chooses what to count. The notebooks count
  finished Games, as the Results tab does (§18).
- **Each Game is judged by its oldest Evaluation set,** as in §18, in the bundle and in the single-Game
  PGN. The PGN's `Annotator` header names the Engine and its nodes, because the Game viewer shows the
  newest set by default and the two can differ.
- **A Game's header lives in `experiment.json`,** in a `games` list. There is no seventh file.
- **Every CSV and JSONL row repeats the Agent, Model and Harness version,** so each file can be grouped
  on its own without a join.
- **The configuration is written out, not only named:** full Harness versions with their lineage, the
  suite's positions and the Price tables' prices. The metric definitions are named by version; their
  formulas are in `experiments.md`.
- **The bundle has a format version** (`kingsturn.experiment/1`, since #220 `/2`, since #222 `/3`). A notebook refuses a format it was not
  written for.
- **A notebook reads one bundle and writes the figure and its numbers.** CI runs it on a small committed
  bundle of scripted Games, and a backend test fails if that sample's format drifts from the API's.

**Why:**

- **Aborted Games hold real model behaviour and real cost.** Leaving them out could not be undone by the
  analysis; filtering them can.
- **Half a Game would change between two exports** of the same Experiment. A Game that is over never does.
- **The same Evaluation set everywhere** means a thesis figure and the Results tab show the same numbers.
- **A bundle must outlive the code.** Versions alone would need this repository at the right commit.

**Rejected:** exporting finished Games only; every Evaluation set of a Game (several judgements per Move
would silently double counts in any analysis that forgot to filter); a `games.csv` (product design §8
fixed six files, and the header fits the JSON); parsing the raw requests and responses into nested JSON
(no longer the exact text the Provider was sent); the sample bundle from a real Experiment (its numbers
could be mistaken for results, and they cannot be worked by hand).

## 22. How Games are played in Azure

**Status:** proposed by Claude while building #35 (2026-12-09, ADR-0034) and confirmed by the owner on
2026-12-10 as built: one Game per execution with a 6-hour limit, a Game whose runner dies is aborted and
not resumed, and all Games of an Experiment are played in the same place.

**Question:** The API stops when nobody uses it, and a Game can take hours. What plays the Games, and can
the way they are hosted change an Experiment's results?

**Decision:**

- **A separate job plays one Game per execution,** started when a Game is queued. Locally the API still
  plays them. Both run the same worker code from the same image.
- **One worker at a time, enforced by the database.** Games are still played one after another in queue
  order (§8), and the Spending caps are still checked before each Game (§9).
- **A Game whose runner dies is aborted, never resumed.** It has no result and is not scored, as before.
- **A release never interrupts a Game.** It waits for the Game to end, or leaves the old runner in place.

**Why:**

- **Results must not depend on the host.** The same code, queue order and Referee settings apply in both
  places. The Referee searches a fixed number of nodes (§11), so a slower machine gives the same Evaluation.
- **One Game at a time keeps the rate limits out of the comparison.** Parallel Games would compete for the
  same tokens per minute, and latency is one of the things measured.
- **Aborting is honest.** A resumed Game would contain a Turn whose model calls were partly lost.

**Consequence for the data:** one Game runs on one release, but an Experiment can span several. Latency
includes the network path to the Models, so it is comparable only between Games played in the same place.
Play all Games of an Experiment either in Azure or locally.

**Rejected:** playing several Games in parallel (faster, but see above); one execution for a whole
Experiment (no safe moment for a release, and one crash looks like any other); keeping the API always on
(pays for idle time and still loses a Game at each release).

## 23. Which software plays the Games in Azure

**Status:** what to build was agreed in #45; passing the images on as files is Claude's choice (ADR-0035).

**Question:** Can the deployed software differ from the software that was tested?

**Decision:** No. CI builds each image once and tests it. Only if every check passes is that same image,
identified by its digest, deployed to Azure. The Game runner job uses the same API image.

**Why:** A result is only as trustworthy as the program that produced it. Before this, the deployed image
was a second build that no test had run, and a commit with failing tests was deployed too.

**Rejected:** building again at deploy time (base images change between two builds); publishing first and
testing afterwards (a failing commit would already be public).

## 24. Asking a Model to explain its Move

**Status:** agreed with the owner on 2026-12-10; built on 2026-12-12 (#222). The wording and the Tool-call
protocol were decided after the trial (#211): §29; how it was built: §32.

**Question:** The owner wants to see what a Model is thinking. Reasoning Models return reasoning text, but
in the first recorded Game gpt-4.1-mini answered with the bare tool call (about 16 output tokens). Where
does the text come from?

**Decision:**

- A **new Harness version** asks for one or two sentences with each Move. The existing versions stay
  unchanged and serve as the baseline.
- The app keeps the two kinds of text apart: an **Explanation** is written because the Harness asks for it;
  **Reasoning** is what a reasoning Model returns by itself.

**Why:**

- **The prompt can change the play.** Writing before moving may help or hurt a Model, so it is a Harness
  change like any other and needs its own version (ADR-0006).
- **An Explanation is not proof of how the Move was chosen.** It may be a justification made up afterwards.
  One shared label would claim more than the data shows.

**Rejected:** adding the request to the existing versions (they are immutable); showing nothing for
non-reasoning Models; a second model call after the Move (extra cost, and surely written afterwards).

## 25. Choosing Tools one by one

**Status:** agreed with the owner on 2026-12-10; built on 2026-12-12 (#220, the warning #221). Reverses
the rejection of "free-form tool lists for each Harness" in §6. See [ADR-0036](../adr/0036-tools-are-chosen-one-by-one.md).

**Question:** Does a Harness version name one of the fixed Tool sets, or are its Tools picked individually?

**Decision:**

- The researcher picks from a list of every implemented Tool when making a Harness version. `submit_move` is
  always included: without it an Agent cannot play.
- The old Tool sets stay as **presets**, so the ladder is still one click away.
- A version that changes more than one thing from the version it was made from gets a **warning**, not a
  block: "You changed 3 things, so you won't know which one caused a difference."

- **As built:** a version stores the list itself, in one fixed order. A list equal to a preset keeps the preset's
  name, any other is called `custom`.

- **What counts as one change (#221):** each Tool switched on or off, each edited text and each changed setting. A
  preset that switches on two Tools is therefore two changes. The name and the Change note do not count, because no
  Model reads them. An edited text is one change however much of it was edited: how much a rewording matters cannot
  be counted, so that stays the researcher's judgement.

**Why:** The owner wants to see which Tools exist and to study single Tools. Under the ladder, the effect of
`try_move` cannot be separated from that of `get_square_info`, because they only come together.

**Cost:** The ladder made each step mean exactly one thing. With free choice, that depends on the researcher
changing one thing at a time.

**Why a fixed order:** the order in which Tools are offered could itself influence a Model. If the researcher's order
were kept, two versions with the same Tools could play differently for a reason nobody recorded.

**Rejected:** a generated name for each custom choice, such as `bare+try_move` (it looks like a preset, and the
list already says it); computing the name when it is read (a preset added later would rename old versions);
fixed Tool sets only. The giveaway rule of ADR-0009 is unchanged: no Tool
exposes the Engine.

## 26. Comparing Agents across Experiments

**Status:** agreed with the owner on 2026-12-10; built on 2026-12-13 (#223). The screen details are in
product design §11.16; the choices made while building it are under "As built" below.

**Question:** What does the Compare screen compare, and which numbers may stand side by side?

**Decision:**

- The researcher picks **2 to 4 Agents from any Experiments**. The screen shows what differs in their
  configuration (prompt, Tools, settings), then how their performance differs.
- **Ratings are left out.** The screen warns when an Agent has few Games or the opponents differ.

**Why:** An Agent is the unit that is compared; an Experiment is a group of them. A Rating is fitted within
one Experiment, so two Ratings from different Experiments share no scale (§12). Accuracy and the rates are
computed per Move or Turn, but still depend on the opponents, hence the warning.

**Rejected:** comparing whole Experiments (their averages mix different Agents).

**As built (#223):**

- **A choice is an Agent in one Experiment**, because its numbers are computed there. The same Agent in two
  Experiments is two choices.
- **"Few Games" is fewer than 5 finished Games**, the threshold of the careful-wording rules (spec #207).
- **"The opponents differ"** when the sets of Agents each choice finished a Game against are not the same. An Agent
  reused in two Experiments is the same opponent in both. Two chosen Agents of one Experiment that played each
  other count as facing "each other", so a direct match-up is not flagged.
- **The title's finding is Accuracy** (who plays more accurately, "evenly matched" under 2 points), worded with
  "so far" below 5 judged Games and neutral while an Accuracy is missing.
- **Different opponents make the title neutral** (decided by the owner on 2026-12-13). Accuracy depends on whom an
  Agent played, so a gap between Agents that faced different opponents is not a finding the title may state; the
  numbers and the warning stay on the page. *Rejected:* stating the finding with the warning beside it, which put
  the claim in the most prominent place and the reason to doubt it in a smaller one.
- **Changing the choice rewrites the address** from the compared choices, so Agents the address named beyond 4,
  or that were unknown, are dropped then; the alert explained them when the page opened.

**On-screen words kept (#224, owner, 2026-12-13):** "Spending cap" stays on screen, although the prototype says
"limit", because the Cost tile, the Spending page and the estimate already use it, and the glossary term and the
screen word then match. *Rejected:* "limit" on screen with "Spending cap" in a tooltip, for one more pair of words to
map.

## 27. The viewer's pace is not the Model's

**Status:** built on 2026-12-11 (#209); the screen details are in product design §11.2.

**Question:** The Game viewer now plays each Turn for at least 2 seconds. Can that pace leak into the
data, or into how a reader judges a Model's speed?

**Decision:**

- **Pacing exists only in the browser.** The worker, the Agent loop, the Turn budget and polling are
  unchanged, so recorded latencies, costs and Game lengths are what they were.
- **Every Turn shows its real thinking time,** the sum of its model call latencies, beside the slowed
  playback.

**Why:** Latency is one of the measured quantities (§1). Slowing the Agents to make Games watchable
would change it. A slowed replay without the real time would make a fast Model look slow.

**Rejected:** delaying the Agents between Turns; polling faster instead of pacing (Moves would still
arrive together whenever a Model answers faster than a poll).

## 28. A Model's words are read from what it sent

**Status:** built on 2026-12-11 (#210); the screen details are in product design §11.3.

**Question:** The Game viewer shows what a Model said with each Turn. Where does that text come from, and how
is it labelled?

**Decision:**

- **The words are read from the stored raw response,** each time a Game is read: the first choice's
  `content` is the reply text, its `reasoning_content` the reasoning text. No column holds them, so the
  Games played before this change show their words too.
- **Under the `text` Tool-call protocol, the reply text is the words before the tool call block.** The
  block is the tool call, shown as a step, and text after it was cut off from the conversation (ADR-0007).
  Under `native` the reply text is kept whole.
- **A raw response that cannot be read gives no text,** never an error, and blank text counts as none.
- **Two labels, kept apart (§24):** reasoning a Model returned by itself is "Reasoning"; other reply text
  is "Message". "Explanation" is reserved for the text a Harness version asks for, once that setting exists.
- **Each tool call becomes a plain-language step with the Tool's answer,** worded by the frontend from the
  Tool's own result text. A Tool it does not know is shown by its real name. The raw calls stay behind
  "Technical details".

**Why:**

- **The raw response is the record (ADR-0017).** A second copy of the text in its own column could drift
  from it, and would be empty for every Game played before it existed.
- **A result text is a stable source for the steps,** because it is part of the Tool set version
  (`experiments.md`): a stored Game's texts never change under it.
- **Calling a Model's reply an "Explanation" would claim it was asked for,** and calling reasoning a
  "Message" would hide that the Model wrote it unprompted.

**Rejected:** storing the texts in new columns at record time (old Games would have none); one label for
all text; showing a `text`-protocol reply whole (its Message would repeat the block the steps show);
parsing the steps in the backend (the plain wording belongs to the screen, as the Tool names
in plain language do, spec #207).

## 29. How the Explanation is asked for: the `text` protocol and one sentence

**Status:** decided by the owner on 2026-12-12, from the Explanation trial (#211); built on 2026-12-12 by #222 (§32). See [ADR-0037](../adr/0037-new-harness-versions-use-the-text-protocol.md).

**Question:** §24 planned one fixed sentence in the system prompt. In the first recorded Game gpt-4.1-mini
called the Tool and wrote nothing beside it. Does each Lineup Model write an Explanation when asked, and
how must it be asked?

**What the trial found** (full tables in `experiments.md`, "Explanation trial"):

- **Under `native` tool calling, asking does not work.** With sentence A or B in the system prompt no Model
  wrote a word beside its tool call (0 of 80 Moves; 0 of 120 with the baseline). Only gpt-4.1-mini answered a forceful wording
  ("a reply that contains only a tool call is incomplete"), and its text then carried fragments of fake
  tool calls. Llama and gpt-oss stayed silent under every native wording.
- **Under the `text` protocol it works for all three.** With sentence A after the system prompt the Models
  explained 94 of 95 Moves in runs 3–4 (gpt-4.1-mini 32 of 32, Llama 32 of 32, gpt-oss 30 of 31). The protocol already says "You may write text before the block"; the sentence turns that
  into an Explanation of one or two sentences.
- **gpt-oss returns Reasoning with every Move anyway,** under both protocols.
- **Llama cannot be offered more than one Tool under `native` on Foundry** (HTTP 400). Under `text` it
  plays `calculate`.

**Decision:**

- **Explanation sentence version 1** is `With each move, write one or two sentences explaining why you
  chose it.`, added on its own line after the system prompt. Every Model gets the same sentence.
- **A Harness version that asks for an Explanation uses the `text` Tool-call protocol.**
- **Its comparison baseline is a `text` version without the sentence,** so that an Experiment changes one
  thing at a time: the protocol change is measured by `text` vs `native`, the Explanation by
  sentence vs no sentence.
- An Explanation stays optional per Move: a Move without one is not an error and costs no Strike (§24).

**Why:**

- **It is the only tested setup that gets an Explanation from every Lineup Model** without changing a Tool.
- **Sentence A in the system prompt** fits §24's design of one fixed sentence that the Harness form can
  switch on, and it tied with the same request in the Turn message (sentence T, 70 of 70 in run 4) while
  leaving the Turn message alone.
- **The protocol switch also lifts Llama's one-Tool limit,** so the Tool ladder above `bare` is open to all
  three Models under `text`.

**Rejected:**

- **Staying `native` with the forceful sentence C:** only gpt-4.1-mini explains, with messy text.
- **An `explanation` argument on `submit_move`:** it changes a Tool, and the spec keeps Tools unchanged.
- **Sentence T in the Turn message:** as effective, but it changes the Turn message template of every
  Harness version that uses it, where §24 adds a single switchable sentence to the system prompt.
- **Native for gpt-oss and `text` for the others:** the protocol would then differ between Models of one
  Experiment.

**Known costs:**

- **`text` changes the conditions for every Model,** which is why the baseline above is `text` too.
- **gpt-oss sometimes falls back to its own tool-call format under `text`** and loops until the model-call
  limit forfeits the Turn (5 Forfeits in 48 Turns with `calculate` in runs 3–4, none with `bare`). A no-tool-call
  reminder that shows the block brought every slip back without a Forfeit in run 5 (5 of 5, against 4 of 9
  with the seeded reminder), but the Explanation then sits on the slipped reply instead of the Move's.
  `text` Harness versions use that reminder (§31).
- **An Explanation is often wrong about the board** (false checks, a misread FEN). That is expected (§24:
  it is not proof of how the Move was chosen) and is itself data for the thesis.

## 30. New Harness versions use the `text` protocol for every Model

**Status:** decided by the owner on 2026-12-12, after the Explanation trial (#211). See
[ADR-0037](../adr/0037-new-harness-versions-use-the-text-protocol.md).

**Question:** §29 puts the Harness versions that ask for an Explanation on `text`. Should the other new
versions, the Tool-ladder setups of spec #207, stay `native`?

**Decision:**

- **Every new Harness version uses the `text` Tool-call protocol, for all three Lineup Models.** The
  seeded `native` versions and their Games stay as they are.
- **Llama's native limit is only shown:** the Models screen states that Foundry lets Llama be offered at
  most one Tool under `native`. Creating an Experiment is not checked against it.

**Why:**

- **One protocol for every Agent of an Experiment** is already ADR-0007's rule; with `text` everywhere the
  Explanation and the Tool-ladder setups can also be compared with each other.
- **Llama can use every Tool set only under `text`** (HTTP 400 with more than one native Tool).
- **All three Models pass ADR-0007's gate on the trial's data.** Read again with the real parser, the
  trial's 599 `text` model calls held 412 blocks, of which 3 were malformed: gpt-4.1-mini 2 of 117 (1.7%),
  Llama 1 of 153 (0.7%), gpt-oss 0 of 142, all below the 10% threshold. The evidence is four positions,
  not the gate's planned 20 (#25, closed unrun on 2026-12-03 when every Model turned out to support
  `native`).

**Rejected:**

- **`text` only where an Explanation is asked:** Tool-ladder Agents would play on another protocol than
  Explanation Agents, and Llama could not climb the ladder on `native`.
- **Refusing Llama + `native` + several Tools when an Experiment is created:** with every new version on
  `text` the case only arises by a deliberate choice, and its Turns abort visibly.

**Known costs:**

- **New results do not compare directly with the `native` baseline of v1.** The `text` baseline version
  (§29) is the reference; ADR-0007's planned gpt-4.1-mini `native` vs `text` Experiment measures the
  protocol itself.
- **gpt-oss wastes model calls under `text`:** 187 of its 329 trial calls held no block (its own
  tool-call format, then empty replies). They are not Malformed tool calls (ADR-0007, amendment), but they
  can reach the model-call limit; §31 is the remedy.

## 31. The `text` reminder shows the tool call block

**Status:** decided on 2026-12-12 (the owner left it to Claude), from run 5 of the Explanation trial.

**Question:** gpt-oss under `text` sometimes writes its own tool-call format instead of a block, and the
seeded reminder ("You did not call a tool. Submit your move by calling the submit_move tool.") does not
show it what to write. Should `text` Harness versions use a reminder that shows the block?

**Decision:** yes. A `text` Harness version's no-tool-call reminder is the block reminder of
`experiments.md` (Explanation trial, run 5), worded for the protocol:

```text
You did not write a tool call block. Submit your move by writing one, exactly like this:
<tool_call>
{"name": "submit_move", "arguments": {"move": "e4"}}
</tool_call>
with your own move in place of e4.
```

**Why:**

- **A format Forfeit loses a Game for a reason that is not chess.** With the seeded reminder 5 of 9 slips
  ended in a Forfeit; with the block reminder 0 of 5, each back within one or two model calls.
- **The Explanation is not lost,** only moved: it is the Message of the slipped reply, which the Turn
  trace and the Game viewer keep.
- **It is a Harness setting, not a protocol change:** the reminder is part of the Harness version
  (ADR-0006), so the `text` protocol v1 and its parser stay as they are.

**Rejected:** the seeded reminder (it names a tool call the Model cannot make under `text`); a lenient
parser that also reads gpt-oss's own format (ADR-0007 rejects lenient parsing as a hidden choice that helps
one Model).

**Known costs:** the samples are small (24 Turns each); the example move `e4` in the reminder could nudge a
Model toward e4, though it only appears after a Model has already failed to call a Tool. Every Model gets
the same reminder.

## 32. How the Explanation setting is stored, sent and shown

**Status:** built on 2026-12-12 (#222), within the owner's decisions of §24 and §29. The choices below were made
while building it; none changes what is asked of a Model.

**Question:** §24 and §29 fix the sentence and the protocol. How is the setting kept, so that a stored version
and its Games stay reproducible, and how does the screen tell an Explanation from a Message?

**Decision:**

- **A version stores which sentence it asks with,** not a yes/no: `explanation_sentence_version`, `null` for
  "asks for none". Every version made before #222 is `null` (migration `0017`, expand-only), so its prompts stay
  byte-identical. A later wording becomes sentence 2 and leaves the versions that use sentence 1 as they are.
- **One function builds the system prompt as sent** (`system_prompt_of`), used by both the Agent loop and the
  preview: the stored prompt, a line break, the sentence; under `text` the protocol and the Tools follow.
- **The sentence is a setting, not part of the system prompt text.** The comparison lists it in the settings
  table and the system prompt diff stays unchanged; the change list counts it as one change.
- **The form leads to `text` but does not lock it.** Switching the Explanation on also chooses `text`; the
  researcher can still choose `native`, where the preview shows the sentence too (the spec asks for both).
- **The label follows the Agent's Harness version.** A Game serves each Agent with the sentence it asks with; the
  viewer labels that Agent's reply text "Explanation", every other reply text "Message", and reasoning stays
  "Reasoning". Under §31's block reminder an Explanation can sit on a slipped reply; it is still labelled
  "Explanation", because the Harness asked for it.
- **Both export formats are bumped:** `kingsturn.harness-version/3` and `kingsturn.experiment/3` add the field.

**Why:**

- **Storing the version number** keeps a stored Harness version's meaning fixed when the wording changes, which
  a yes/no would not (ADR-0006: a version never changes).
- **One function for Game and preview** means the preview cannot show a prompt the Model never gets.
- **A setting row instead of a diff line** shows the reader one deliberate change, not an edited prompt.

**Rejected:** a boolean `asks_for_explanation` (it would silently follow a future wording); writing the sentence
into the stored system prompt (an edit by hand could then not be told from the setting, and the comparison would
show a text change); refusing `native` with the setting (ADR-0007 keeps the protocol a researcher's choice);
labelling by the text's position (a reply cannot tell whether it was asked for).

## 33. Matching the app to "Final mix"

**Status:** decided by the owner on 2026-12-13, in a grilling of the review
[`docs/reviews/2026-12-13-final-mix-diff.md`](../reviews/2026-12-13-final-mix-diff.md). Each decision is a
subsection below; the review marks its rows as decided.

**Question:** The redesign of spec #207 is merged, but the app does not look like "Final mix", the prototype the
owner chose. Which of the two wins where they differ?

**Decision:** **Final mix wins** on every difference of look and words, except what the owner and Claude agreed
otherwise in the session of 2026-12-12/13 (the review's table K: the neutral Compare title when the opponents
differ, §26; "Spending cap" on screen, §26; the Explanation switch also choosing `text`, §29, §32) and what the
subsections below keep. Where Final mix leaves out something a user story asks for, the owner decides it here.

**Why:** the owner chose Final mix's look, and the first build followed the docs wherever they and the prototype
differed, which left the app looking unlike the choice. Behaviour stays with the docs; the look follows the
prototype.

**Rejected:** spec #207's rule that "where the prototype differs from the docs, the docs win", for the look of the
screens.

### 33.1 The theme switch and the Game queue stay as built

**Decision:** the theme switch keeps its three icon buttons (light, dark, system) in a glass pill at the right end
of the bar, and the Game queue keeps its chip with the state in a word or two, both as built in #208 (product
design §11.1). Final mix's single "Dark" button is not copied.

**Why:** Final mix's theme button was a placeholder: it only showed "The light theme comes after you pick a
direction". The built pill shows all three choices at once (story 73). Final mix has no queue control, and story 40
needs Stop and Resume on every page.

**Rejected:** one nav-style button opening a menu of the three themes (hides the choices behind a click); one
button that cycles through them (you cannot see the next state before choosing it); dropping the queue chip.

### 33.2 The API status stays at the foot of the page

**Decision:** "API online — v0.1.0 (local)" stays under every page, as built in #208 (product design §11.1),
although Final mix has no footer. It takes Final mix's text styles like the rest of the page.

**Why:** the owner finds it useful: it shows at a glance that the API is up and which version and environment
the screens come from, which matters when the same app runs locally and in Azure.

**Rejected:** dropping it and relying on the load errors (§11.15), which only speak once a read has failed; the
version in a tooltip on the app's name (hidden).

### 33.3 Sentence case and Final mix's words on screen

**Decision:**

- **Sentence case on screen:** a capital only at the start of a heading, label, button or sentence. Glossary terms
  are written in lower case inside a sentence: "6 of 10 games played", "3 turns behind the real game", "Your
  experiments". Names keep their own spelling: Model names, AI setup names, "KingsTurn".
- **Final mix's words** where it has words for something: "Watch the game", "See the match", "illegal try", "The
  referee is reviewing the game".
- **Where a plain word replaces a glossary term,** it is wrapped in a `Term` tooltip that names the exact term
  (product design §11.15), e.g. "illegal try" → "Exact term: Illegal move attempt".
- Code, the API, test fixtures, the docs and the thesis keep the capitals and the terms of `CONTEXT.md`. The UI
  skill's "Words on screen" gets the rule in the ticket that builds it.

**Why:** the capitals mark glossary terms in writing that must be exact; on screen they read as odd capitals to
the reader of §11, who has basic chess and AI knowledge. `CONTEXT.md` binds code, issues, tests, docs and the
thesis, not the screen, and the `Term` tooltip keeps the exact term one focus away.

**Rejected:** the glossary capitals on screen (the first build's choice); lower case without a tooltip for
replaced terms (the reader would lose the link to the thesis's words).

### 33.4 The app's sizes for text and controls, Final mix for the rest

**Decision:**

- **The app keeps its sizes** for text and controls: body text 14px; nav items with 16px icons; buttons (`h-9`, small
  `h-8`), icon buttons, inputs and labels as built; headings h1 30px, h2 24px, h3 18–20px. Display text takes that
  scale too: the Home headline is an h1 of 30px, not Final mix's 62px.
- **Final mix wins on everything else:** colours and fills (the current page as an orange outline on orange 22%, the
  orange main button, white for a selected choice, the switch's colours), shapes and radii (the 10px rounded nav item,
  12px inputs), the spacing between panels, the page width, the layout of each screen, motion, the boards and the
  scoreboard, whose sizes are layout, not type.

**Why:** the owner compared both at 1440×900 and prefers the app's denser type: Final mix's 16px text and larger
controls make every screen feel bigger than it needs to be, most visibly in the top bar.

**Rejected:** Final mix's 16px base and its larger controls and headings (the first reading of "Final mix wins");
keeping the app's brown pill for the current page (a size choice does not carry over to colour and shape).

### 33.5 A solid fill per Model for scoreboards and badges

**Decision:** each Model gets a solid **fill** and the text colour on it, beside its line colour and tint (product
design §11.1). The scoreboard slabs and the Experiment cards' badges use it. The values are the same in both themes.

| Model | Fill | Text on it | Fill of a second Agent of the Model |
| --- | --- | --- | --- |
| gpt-4.1-mini | `#3f63e0` | white | `#8ca1ec`, text `#141833` |
| Llama | `#f97316` | `#141833` | `#fbb27e`, text `#141833` |
| gpt-oss | `#00a888` | `#141833` | `#7ee0c8`, text `#141833` |
| Any other Model | `#8a8fb0` | `#141833` | `#c3c6dc`, text `#141833` |

A Model that joins the Lineup gets its fill, text and tint then, checked with the `dataviz` validator; until then it
is "other". When two Agents of the same Model meet, the second (the larger id, §11.2) takes the tint fill, and the
setup's name under each name tells them apart.

**Why:** Final mix's solid slabs are what the owner chose, and they pass WCAG AA: white on `#3f63e0` is 5.2:1,
`#141833` on `#f97316` 6.2:1 and on `#00a888` 5.8:1. Product design §11.4 rejected solid bars because white text
on the Model *line* colours fails 4.5:1; that was true of those colours, not of these fills, so the reason no longer
holds. The text's contrast is against the fill, not the page, so one set serves both themes.

**Rejected:** tinted glass with a coloured edge (the first build, §11.4); the Model line colours as fills (white
text fails); Final mix's badge orange `#e8691b` for Llama beside the slab's `#f97316` (two oranges for one Model;
the main buttons' orange stays the open question of spec #207).

### 33.6 Display names: Models in the Lineup, AI setups as typed

**Decision:**

- **Each Lineup Model has a display name and a short name** ("GPT-4.1 mini" / "GPT", "Llama 3.3" / "Llama",
  "GPT-OSS 120B" / "GPT-OSS") in `LINEUP` (§16). `GET /api/models` serves them, and so does every Agent reference
  that already names the Model (spec #207). A badge shows the short name's first letter. A Model outside the Lineup
  is shown by its deployment name. The deployment name stays on the Models page and in a `Term` tooltip.
- **An AI setup is shown by the name it was given.** No field is added. Existing Harness versions keep their names
  (`native-bare-v1`, `-v2`); the form's name field suggests a plain phrase ("e.g. board and move testing").
- **An Agent on screen** is "short name, setup" where space is tight ("GPT, native-bare-v2") and "display name ·
  setup" elsewhere.

**Why:** §16 keeps the Lineup in one backend list and rejected a second list in the frontend, which would drift.
Tool names are words for the screen and live in the frontend (§11.12); Model names are facts about the Lineup. A
Harness version never changes (ADR-0006), and the seeded names are cited in `experiments.md` and the journal, so
renaming them would break that link.

**Rejected:** a frontend table of Model names (§16's drift); a changeable display label for AI setups outside the
version (a migration and a mutable field for two seeded names); new seeded versions with plainer names only for the
look (a version is made for an experiment, not for the screen).

**As built (#252):** the Agent references carry the Model's two names but not the setup's name. The screen reads the
setup from the Agent's name, which `agent_name` always makes `<deployment> · <setup>`, and shows a name of any other
shape unchanged. The deployment name has its own column on Models; elsewhere it is in the `Term` tooltip only where
the Model's name is not inside a button. Rejected: a setup name in every Agent reference (a wider API change for a
value the name already holds).

### 33.7 The referee's review says how many moves it checks, not how far it is

**Decision:** while the referee reviews a Game, the Game viewer shows Final mix's spinner and the heading "The referee
is reviewing the game" (at the sizes of §33.4), and under it "Checking 17 moves": the number of Moves the Game has,
which the frontend already knows. There is no progress count and no time estimate. The API does not change.

**Why:** an Evaluation set is stored whole, once the referee has judged every Move, so nothing exists to count while it
works (spec #207 and product design §11 say the same). A count would need the referee to store its progress per
position, in Azure from inside the Game runner job, which is backend work and a migration for a waiting screen. The
number of Moves tells the reader the size of the job without claiming progress.

**Rejected:** Final mix's "Checking move 1 of 17" (needs stored progress); a time estimate from about 2 s per position
(§11.5), which the job's start-up in Azure makes unreliable.

### 33.8 The Game viewer's drawer keeps every ability in Final mix's order

**Decision:** the "Moves and details" drawer takes Final mix's look (440px, a close button, the moves in a grid
`34px 1fr 1fr`, the current Move on orange, the move-class legend under the list). From top to bottom:

1. the moves and the legend;
2. "Technical details of Qe7" under the chosen Move, closed at first, holding the **full** Turn trace: Turn message,
   Notes, raw requests and responses, tool calls and what they answered, tokens, latency and cost (story 26);
3. a small "Referee" group: the best-move switch, off at first (story 33), and the Evaluation set choice, shown only
   when the Game has more than one set (story 34);
4. "Game summary", a closed disclosure with the totals per Agent;
5. "Download PGN" at the foot (story 34).

**Why:** Final mix already puts the technical details under each Move, which keeps story 26 once the whole trace is
in it. The best move, the Evaluation set and the PGN are kept by stories 33 and 34; Final mix only leaves them out of
the drawing. Most Games have one Evaluation set, so a choice with one option would be noise.

**Rejected:** dropping what Final mix does not draw (breaks stories 26, 33, 34); the Turn trace as one panel for the
Turn on the board, as built in §11.4 (Final mix ties it to the Move chosen in the list); the summary open at first
(the verdict already says who played better).

**As built (#255, product design §11.22):** the key under the moves names all five symbols ("!! great, ★ best,
?! inaccurate, ? mistake, ?? blunder"), not only the three of Final mix's example game, since any Game may need the
other two; the Referee group appears only once an Evaluation set exists, since a switch with no best move to show
would be noise, for the same reason as a choice of one set.

### 33.9 The Experiment's title row: Final mix's buttons, the rest in the drawer

**Decision:**

- **The title row** has the Experiment's name (h1, §33.4) and at the right: "Watch game 7" only while a Game of this
  Experiment is running; "Agents and setups"; and the main button "Play more games", which opens the existing queue
  form with its estimate.
- **The muted line under the name goes.** Games played are in the scoreboard's middle, the spend in the cost tile.
- **The "Agents and setups" drawer** starts with the Experiment's status and Opening suite, and ends with "Download
  export bundle".

**Why:** Final mix keeps the title row to what the reader does next. Its "Play 2 more games" queued at once, which
story 55 forbids: the estimate against both Spending caps comes first (§11.15). Story 56 keeps the Agents, their
setups and the Export bundle; together in the drawer they are the Experiment's reference material.

**Rejected:** queueing from the button without the estimate (story 55); keeping the status line and three buttons
(the first build; Final mix shows the name alone); the Export bundle as a fourth button in the row.

**As built (#257, product design §11.24):** "Play more games" opens the Games tile, whose queue form shows the
estimate first, rather than a copy of the form in a dialog. The scoreboard says "73% accuracy" under each Model as Final
mix does, and names the setup before it only when both Agents play the same Model, since only the setup tells them
apart then. Rejected: a second queue form (two copies to keep alike); the setup always on the scoreboard (Final mix
leaves it out, and the drawer has it); never (two Agents of one Model would read the same).

### 33.10 AI setups: the list at one address, Final mix's form at another

**Decision:**

- **`/harnesses`** is the "AI setups" page: the list of setups and the comparison of two, with the main button "New AI
  setup" at the right of the title.
- **`/harnesses/new`** is Final mix's form in three panes; "New version from this" opens `/harnesses/new?from=<id>`.
- **The form pane:** Name; "Prompt" (the system prompt, in the text font); the Explanation switch; "Randomness", a
  slider over the temperature range with "Predictable" and "Surprising" under it; and a closed "Technical details"
  holding the Turn message template and the reminder (monospace, because they hold placeholders), the Tool-call
  protocol, reasoning effort and the five Turn budget fields.
- **The Tools pane** as in Final mix: preset buttons, a switch at the right of each Tool, "Always on" for "Play a
  move", a mark beside a changed Tool.
- **The "What you changed" pane:** the changes and the warning; "Why this change?", the Change note, required when
  the version is made from another; "Preview what the model reads", which opens the existing preview; "Save AI
  setup", disabled until something changed and the note is written, with the reason under it; and "Cancel".

**Why:** Final mix draws only the form; story 72 keeps the list, the comparison, the Change note and the preview. Two
addresses give the form the width its three panes need and give "New version from this" a link of its own. The Change
note is the "why" of the changes, so it belongs where the changes are listed. A disabled Save with its reason in words
says the same as the first build's message, at the place the reader looks.

**Rejected:** the list, the comparison and the form on one page (the first build; no room for three panes); the
Change note at the foot of the form, away from the changes; Save always enabled (§11.13's choice, which rested only on
the issue asking to say so).

**As built (#260, product design §11.27):** four choices were made in the build. Until §33.20 is built (#261),
`/harnesses/new` without `from` asks which setup to start from, listing them newest first, so "New AI setup" never
leads to an empty page. The slider cannot express "no temperature" (`null`, the provider's default), so a switch
"Provider's default randomness" in "Technical details" keeps that choice; the slider then reads "Provider's default".
The changes take Final mix's words ("Added 'Test a move'", "Edited the prompt", "Randomness is now 1.2"), each setting
as "… is now …" without the old value, which the pane's subtitle names. The changed-Tool mark is `#ffb27d` in dark and
the switch's `#b9400c` in light, where Final mix's light peach falls below 3:1. Rejected: a link to the newest setup
for "New AI setup" (it would quietly copy one setup's choices, the opposite of §33.20); dropping the provider's default
(a version could no longer be made with it).

### 33.11 "Who is ahead" with two Agents: measures first, wins and Ratings when opened

**Decision:**

- **The closed tile** (two Agents) shows Final mix's measure bars: a legend, then per measure two bars growing outwards
  from the centre with the numbers at their ends: Accuracy, best or great moves, illegal moves tried per 100 turns, and
  average thinking time per move. Its title keeps §11.7's rule (more wins against the other).
- **The opened tile:** Final mix's sentence, the score (Barlow, 100px), the measure bars; then the win/draw/loss bar with
  its data and downloads (§11.7); then the full leaderboard with Ratings, intervals and the provisional mark (story 47).
- **Three or more Agents:** unchanged (§11.8).

**Why:** the scoreboard directly above the tiles already shows the score, so a win bar in the closed tile says it
twice; the measures show why one Agent is ahead. Every measure is served per Agent by the results already
(`accuracy`, `move_classes`, `illegal_move_attempts_per_100_turns`, `latency_per_turn_ms`). The API measures time per
Turn; a Turn ends in one Move, so "per move" names the same number in plain words.

**Rejected:** the win bar and Ratings in the closed tile (the first build); dropping them (stories 47 and the
head-to-head of §11.7 keep them).

### 33.12 Compare: cost per move, five plain rows, and a toast below two

**Decision:**

- **"How they played"** uses Final mix's bar rows (a short name, a bar in the choice's colour, the value). The cost
  measure is **"Cost per move"**.
- **"N things differ"** is Final mix's table: Model, Tools (one phrase, "7 of 9, including see the board and test a
  move", with the full list in a tooltip), Asked to explain, Randomness and the Prompt, shown in full in the text font
  with its changed lines marked. Differing rows are bold. The other settings (Turn message template, reminder,
  Tool-call protocol, reasoning effort, Turn budget) follow in a closed "Technical details" part of the same table. The
  heading counts every differing row.
- **Fewer than two:** removing the second-to-last choice is refused with the toast "Keep at least 2 to compare",
  announced as a status. A page that opens with fewer than two (from the address or a first visit) says so in a
  sentence, as built in #223.

**Why:** the API serves cost per move per Agent, and per move does not punish an Agent for longer Games. Final mix's
five rows are the settings a reader compares first; story 59 and #223 still need every setting and the full prompt,
so the rest stays one click away. Refusing the removal keeps a comparison on screen; a page opened with fewer than two
has nothing to refuse, so only a sentence can help there.

**Rejected:** "Cost per game" (not served, and it grows with Game length); only Final mix's five rows (breaks story
59); every setting open at once (the first build's 15 rows); the sentence alone after a removal (Final mix's refusal
keeps the screen useful).

### 33.13 The light theme: product design §11.1, with Final mix's new parts mapped onto it

**Decision:** the light theme keeps the owner's choices of product design §11.1 (bold glows; white pills for the main
button, the current page and the selected option; orange-tinted secondary buttons; `#b9400c` for marks; muted text
`#4a4d5e`). What Final mix adds to the dark theme is carried over like this:

| Part | Light |
| --- | --- |
| Current page | The white pill with a 1px ring in `#b9400c` |
| Main button, selected choice | The white pill |
| Focus | A 3px outline in `#141833`, 2px apart |
| Switch, on | Track `#b9400c`, white knob |
| Board squares, scoreboard slabs, badges | As in dark (§33.5): solid colours that carry their own contrast |
| Warning box, toast | Final mix's shapes on light glass; the warning box with a `#b9400c` edge |

Every pair is checked against 3:1 (marks) or 4.5:1 (text) over the bold glows, as §11.1 did, in the final check.

**Why:** Final mix has no light theme; the light theme the owner chose on 2026-12-11 stays, and only the parts Final mix
changes in dark need a counterpart. Final mix's white focus outline and orange outline would not show, or would not
pass, on a light page, so their shapes stay and their colours follow §11.1.

**Rejected:** deriving light again from §9's royal blue (replaced by the owner in §11.1); a white focus outline in both
themes (invisible on light).

### 33.14 Home: "New experiment" beside "Your experiments"

**Decision:** the button at the right of "Your experiments" on Home is "New experiment", a plain button in Final mix's
style, as built (§11.6) but in sentence case (§33.3).

**Why:** a button beside a list makes one more of that list. The path to a first Game goes through an Experiment, and
the new-Experiment form already says when no AI setup exists and links to it. "New AI setup" has its own main button
on the AI setups page (§33.10).

**Rejected:** Final mix's "New AI setup" there (it makes something the list does not show).

**As built (#256, product design §11.23):** the rest of Home follows Final mix too, with two choices made in the build.
A card says "A game is live" where Final mix says "Game 7 is live": the API counts an Experiment's Games by status, not
by number, and a number derived from the counts would be false whenever the queue runs an Experiment's Games out of
order. The main button is "Watch the game" for a finished Game as well, since the Game viewer replays it. "See the
match" replaces "Experiment" without a `Term` (§33.3), because a link cannot hold the tooltip's button (as for Model
names in buttons, §33.6); the Experiment's page names the term. Rejected: "See the game" for a finished Game (two
words for one button); a number from the counts (can be wrong); "See the experiment" to keep the term (Final mix's
words win, §33).

### 33.15 Opened tiles: Final mix first, every built ability after it

**Decision:** each opened tile of the Experiment takes Final mix's look and order for what Final mix draws, and keeps
everything product design §11.9–§11.11 and §20 built that Final mix leaves out, after Final mix's part and in its styles.

- **Games:** Final mix's switch ("Mini matches" / "One row per game") and its cards (a board per Game, the piece and
  points above and below, the ending in words); kept: the pages, the view and page in the address, opening at the
  running Game, aborted Games and "Single game" (§11.9).
- **Play quality:** Final mix's three graphs side by side; kept: their finding titles, numbers instead of dots below 5
  Games (story 51), the keyboard path through the dots and the downloads (§11.10, story 57).
- **Tool use:** the heatmap in Final mix's one blue hue; the routine as chips joined by "then" with its share of the
  Turns; kept: the other routines as smaller chip rows, "0.00", "not offered" and the dash, the "All Tools" column, the
  case of only a move to play and the note on Forfeits (§11.11).
- **Cost:** Final mix's 16px meter with "of the Spending cap" (§26) and a bar per Model; kept: the numbers and tables
  of §20, in Final mix's table style.
- **Who is ahead:** §33.11.

**Why:** Final mix and the built tiles show mostly the same content; Final mix shows less of it. The rule of §33 gives
Final mix the look, and the stories and the research design keep the rest.

**Rejected:** only what Final mix draws (drops stories 49, 51, 57 and the measures §11.11 and §20 rely on); the built
tiles as they are (not the chosen look).

**As built (#258, product design §11.25):** Final mix's two sentences come from fixed rules, like every finding.
"Who is ahead" names the measures of §33.11 that the leader by score leads, each by at least the even gaps the tile
titles use, and says "N games is a small sample, so this could still change" below 5 Games. "Cost" gives what the
queued and running Games cost at the average of those paid for so far (finished and aborted), and nothing without
both. The opened Games cards keep the board library (this section, §33.17) rather than thumbnails. Rejected: a
model-written explanation (not reproducible); a pace from the Price table (the reader cannot check it against the
spend shown).

### 33.16 Where Final mix meets the accessibility rules, the rules keep their effect

**Decision:**

- **Counting numbers** (the Accuracies of the verdict and elsewhere) count up for the eye only: the changing text is
  hidden from screen readers and a hidden copy holds the final value from the start. Under reduced motion the number
  shows at once (story 78).
- **Move-class bars** take Final mix's shape (24px, 2px gaps, 3px radius) and legend, and keep the class symbol on each
  part wide enough for it and in the legend ("Great ‼"). The tooltip keeps the class and the count.
- **An illegal try in the Turn strip** is a hollow block outlined in Final mix's `#ff8a80`; the caption says "A hollow
  red block is an illegal try".

**Why:** product design §9 says move classes are never shown by colour alone, and §11.5 rejected a count-up because a
screen reader would hear every number. A filled pink block differs from a step only by colour, which a colour-blind
reader cannot find (story 79). Each rule keeps its effect while the look follows Final mix.

**Rejected:** Final mix as drawn in these three places (it breaks §9, §11.5 and story 79); no count-up at all (Final
mix's motion is the chosen look, and the fix costs nothing).

### 33.17 Board thumbnails are pictures, not boards

**Decision:** the 52px final positions in the closed Games tile (Final mix's C10 and E7) are SVG pictures drawn by our
own code from the FEN the API serves: 64 squares in Final mix's blues and the pieces as Unicode chess glyphs. The board
library stays on the Game viewer, Home's board and the opened Games tile. ADR-0014 gets an amendment saying so.

**Why:** product design §11.9 left boards out of the closed tile so that the overview would not download the board
library (also §11.6 and spec #207). A picture of a position needs none of the library, so Final mix's thumbnails cost a
few dozen lines and no dependency.

**Rejected:** react-chessboard in the closed tile (the overview's first load grows by the library); no thumbnails, as
built (not the chosen look).

**The same rule for graphs:** Final mix draws its graphs (the story of the Game, the advantage lines, the measure and
cost bars) in its own SVG and CSS. Their look is copied with the means ADR-0014 already allows: Recharts for graphs
with axes or values to read (the story of the Game keeps its keyboard path and point labels, §11.5), plain elements
for bars and small lines, as the overview already does (§11.7).

**As built (#254):** the story of the Game fills the area above the baseline in White's colour and below it in
Black's, where Final mix fills it all in GPT's colour (its example game had GPT ahead throughout); with two colours the
graph says who was ahead in any game. The verdict's heading is 20px, not the app's 24px h2 (§33.4), so that it fits the
144px dock beside the story. Rejected: one colour (wrong for a game the other side led); the 24px heading (the dock
would grow and the board shrink).

### 33.18 Models and Spending in Final mix's patterns

**Decision:** the two pages Final mix does not draw are built from patterns it draws elsewhere, at the sizes of §33.4,
without the wrapping panel.

- **Models:** h1 "Models" with the subtitle "The models KingsTurn can play, what they cost, and whether they answered the
  last check." One pane per Model in three columns (Home's cards): a 38px badge in the Model's fill (§33.5), the display
  name as h3 and a muted line ("Non-reasoning · tier 1 · OpenAI"); then key–value rows in Final mix's table style: "How
  it asks for tools" and "Last check" (each a `Term`), "Price per 1M tokens" (in / out); at the foot "Deployment:
  gpt-4.1-mini" (§33.6).
- **Spending:** h1 "Spending" with the subtitle "Where the credit went." A top pane with "$0.31 of the $10.00 spending
  cap" and Final mix's 16px meter, the Price table line, and unpriced model calls in the warning box. Then two panes side
  by side: "By experiment" (the name as a link, a 10px meter against its own cap, "$0.12 of $5.00") and "By model" (the
  badge and display name, a bar of its share of the spend in its fill, the amount, the number of model calls). Every
  number is in text. The empty state keeps its link to create an Experiment.

**Why:** the owner asked for these pages to match the look of the drawn ones. The Lineup has three Models, so a sortable
table buys nothing, while a card shows each Model's colour and badge as every other screen does. Spending reuses the cost
tile's meter and Compare's bar rows, so the same numbers look the same everywhere.

**Rejected:** the sortable tables restyled (the first build in a new skin; a table of three rows); a meter or bar without
its number in text (§9, story 79).

**As built (#262, product design §11.29):** three choices were made in the build. The global line keeps its share in
text ("$3.50 of the $60.00 spending cap (5.8%)"), as do each Experiment's line and each Model's amount, because the
meter and the bar show a share and §9 asks for every number shown in a bar to stand in text. The by-model row says "1
model call" in the singular. The Experiments list, which grows with every Experiment, stays the sortable table, now in
one glass panel with "New experiment" as the main button beside the title (as on the AI setups page, §33.10).
Rejected: the Experiments list as cards (Home already shows them so; the list is where they are sorted and compared);
dropping "Price table" from the Models card (the reader must know which table a price came from).

### 33.19 Presets as three buttons for the base sets

**Decision:** the Tools pane has Final mix's three buttons, one per base set of ADR-0009: "Move only" (`bare`), "See the
board" (`observe`), "See and test moves" (`calculate`). Pressing one sets the core Tools to that set and leaves "Leave a
note" and "Look up an opening" as they are. A button is shown as on while the core Tools equal its set. A muted line
under the buttons names the preset the whole choice equals ("Equals preset calculate+memory") or says "Custom choice".

**Why:** the 12 presets are three base sets times four optional layers, and the layers are two Tools that already have
their own switches. Three buttons cover every preset in two steps, and the line keeps ADR-0036's naming visible.

**Rejected:** a button per preset (product design §11.12: twelve buttons above nine switches); the select of §11.12 (not
the chosen look).

### 33.20 AI setups can be built from zero

**Decision:**

- **"New AI setup"** opens `/harnesses/new` without a source. The form is filled with **starting values served by the
  API** (a new read): a short neutral system prompt, the standard Turn message template with its four placeholders, the
  `text` protocol (ADR-0037), the "Move only" Tools, no Explanation, and the default temperature and Turn budget. Every
  field can be changed or cleared.
- **The side pane** is "This setup" instead of "What you changed": a summary (Tools "1 of 9", protocol, Randomness,
  Explanation) and no change count or warning.
- **The note** is "Why this setup?", required as for every version (product design §7), and stored as the version's
  Change note with no source. The version is the root of a new lineage, as the seeded `native-bare-v1` already is.
- **The API:** `based_on_id` becomes optional on `POST /api/harness-versions`, and a read serves the starting values.
  Both only add.

**Why:** the owner wants to start a setup without carrying another one's choices. Storage already allows a version
without a source (the seeded root); only the create request and the form required one. Starting values, rather than empty
fields, keep every draft valid from the first key: an empty Turn message template would fail on its placeholders. They are
served by the API so that the frontend does not keep a second copy of the defaults.

**Rejected:** only "New version from this" (the first build); an empty form (invalid until every field is filled; the
template's placeholders are easy to forget); starting values written into the frontend (a second copy that drifts, the
rule of §16); no note for a version from zero (§7 requires the reasoning for every version).

**As built (#261, product design §11.28):** the read is `GET /api/harness-versions/starting-values`. Three choices were
made in the build. "The default temperature" is `null`, the provider's default: the domain has no temperature of its
own, and `null` is the one value that chooses nothing (the slider reads "Provider's default"). The starting name is
`new-setup-v1`, so the values pass the preview and the form as they are; the researcher renames it. The system prompt
says what the game is and what to do, no strategy and no Tool names (under `text` the protocol and the Tools follow
it). The values are recorded in `experiments.md`. Rejected: a temperature of 1.0 as the seeded versions have (a choice
made for the researcher); an empty name (the starting values would fail the preview).

### 33.21 Compare's choices: Final mix's buttons, grouped by Experiment

**Decision:** the choices are Final mix's buttons (a colour dot and "short name, setup"; white 22% when chosen),
grouped under each Experiment's name as a small muted label, newest Experiment first, 10px apart within a group.
Elsewhere on the page a chosen Agent's label adds its Experiment only when two choices would otherwise read the same.

**Why:** a choice is an Agent in one Experiment (§26), so the same Agent in two Experiments is two choices that Final
mix's single row would show as two identical buttons. Groups also keep a long list of Experiments readable.

**Rejected:** Final mix's single flat row (identical buttons, no Experiment); the Experiment in every button's label
(long buttons for the common case of one Experiment).

**As built (#259, product design §11.26):** the Tools phrase names the first two Tools after "Play a move" in the
Tool server's order, since a rule must pick them for any set; the heading with none differing reads "Nothing
differs"; a fifth choice is still refused with #223's sentence, as only the removal was decided; "Finished games"
stays the first measure of "How they played", for the sample size; and the choice names in the bar rows wrap instead
of being cut, since real setup names are longer than Final mix's.

### 33.22 The glows lean by side and never pass the measured strength

**Status:** proposed by Claude while building #263 (Final mix's motion), where Final mix and the contrast rules met;
confirmed by the owner on 2026-12-15 after comparing screenshots of the glows at 75% and at their old strength.

**Question:** Final mix's glows (review row T7) rest at 55% and the thinking side's glow brightens to 100%. Its blue
glow is GPT's and its orange glow Llama's. In the app any two Models play, and the contrast table in `index.css`
(§33, #251) was measured with the glows at today's strength, where the darkest case (muted text on a hovered panel
over the orange glow) is 4.5:1, right at WCAG AA. How bright may a glow get, and which one leans?

**Decision:**

- **Full strength is today's strength.** The glow that leans in goes to the strength the contrast table was measured
  at; at rest both show at 75% of it, and the one that does not lean dims to 50%. Final mix's drift (7vw, 16vh toward
  the middle over 2s) and timing (opacity 1.2s) are kept.
- **The glow leans by side:** White's panel is at the left of the Game viewer, under the blue glow at the top left;
  Black's at the right, under the orange one at the bottom right. Home leans the same way for its live Game. The
  glows keep their colours whatever Models play.
- **Under reduced motion** the glows stay at rest; they do not jump to the leaning state either.

**Why:** brightening a glow past the measured strength would take muted text under 4.5:1 (computed: about 3.4:1 on a
hovered panel over a glow at 1/0.55 of today's), so the only way to brighten without breaking §33.16's rule is to
rest lower. 75% keeps the resting page close to the bold glows the owner asked for in §11.1, while the leaning glow
still visibly brightens (1.33×) and the other dims. Leaning by side matches where each Agent's panel is; leaning by
the Model's colour would need a third and fourth glow colour for gpt-oss and other Models, and would lean the blue
glow toward the right when GPT plays Black.

**Rejected:** Final mix's 55% rest (pages without a Game would look much fainter than today); brightening above the
measured strength (fails AA); recolouring the glows to the playing Models (every pair would need its own contrast
check); jumping between states under reduced motion (a sudden change of the whole background on every Turn).

**As built (#263, product design §11.30):** the entrance and the line drawing follow Final mix's values (18px, 420ms,
35ms apart, at most 280ms; 1100ms). An advantage line is a filled area, not a stroke, so lines are uncovered from left
to right instead of dashed; the story of the Game is uncovered the same way, its points with it. An Experiment's tiles
rise in when the screen opens, not again when a tile opens or closes, as in Final mix.

### 33.23 The final check: a red illegal try in light, the larger board kept

**Status:** decided by Claude in the final check (#264), under §33.13's rule that every new colour pair is measured
over the bold glows; confirmed by the owner in PR #281 (2026-12-15).

**Question:** the final check compared every screen with Final mix and measured every colour pair added after #251.
Two things did not match Final mix: Final mix's pink for an illegal try (`#ff8a80`, rows G7 and G10) is 1.8:1 at worst on a
light panel, under the 3:1 a mark needs, and the Game viewer's board is 516px at 1440×900 where Final mix's is 462px
(row G1). What wins?

**Decision:**

- **The light theme's illegal try is `#d93a3a`**, a deeper red, 3.6:1 at worst on a panel over the blue glow. The dark
  theme keeps Final mix's pink (3.8:1). The diamond in the steps and the hollow block in the strip both take it.
- **The board keeps its size.** Final mix leaves 92px under the dock for the switcher between its variants, which the
  app does not have; the app gives that height to the board, so it grows with the window. Every other measure of the
  Game viewer matches (the dock, the Agent panels, the gaps).
- **Error sentences use the plain word without a `Term`.** The API's errors are shown as one sentence
  (`shared/api/client.ts`), which cannot hold a tooltip; "Harness version" there becomes "AI setup", the word every
  AI setup screen uses, and those screens' titles carry the `Term` that names the exact term. An exception to §33.3's
  third bullet, as §33.14 makes one for links.

**Why:** §33.13 maps Final mix's parts onto the light theme by keeping their shapes and changing a colour that does not
pass; the pink is the only colour added after #251 that failed. The 92px is prototype chrome, not design: copying it
would leave an empty band under every Game viewer.

**Rejected:** the pink in both themes (fails 3:1 in light); a `Term` inside an error sentence (a string has no place
for one); the board's orange-red `#ff5d50` (a line on the board, also under 3:1 on a light panel); shrinking the board
to Final mix's 462px.

## 34. The page that explains KingsTurn

**Status:** decided; the page is specified in [`how-it-works-page.md`](how-it-works-page.md) (§34.5) and not built yet. The
decisions below were made by the owner on 2026-12-17, in the first round of a grilling. The first prototype was judged
the same day: **§34.2 replaces the picture (stars with orbits) and the chapters**, and where it differs from this section
or §34.1, §34.2 wins. The second prototype is the Queen (§34.3), where the owner also made the pieces matte and black in
both themes; §34.4 makes the opened Queen clearer. The owner accepted it on 2026-12-18.

**Question:** The thesis must explain what Models, Harnesses, Tools, a Turn and the scoring of Moves are, and how the
software fits together. How does the app itself show this to someone who has not read the thesis?

**Decision:**

- **An interactive page of its own in the app,** an ordinary tab behind the same sign-in as the rest (ADR-0013). It
  reads no database and calls no API.
- **Its reader is a person alone** with basic chess and basic AI knowledge, the reader of product design §11. It must
  explain itself, and also work on a projector at the defence: large text, and → / ← to step.
- **One scene, two ways through it.** The **tour** moves the camera from step to step, with next, back and autoplay, and
  is how the page opens. **Explore** lets the reader leave the tour at any step to pan, zoom and click, and return to
  the same step.
- **The picture is stars with orbits, not neurons.** A Model is a star. Its Harness is what orbits it: system prompt,
  Tools, Turn budget, settings. A Game is two such systems with the board between them, and light pulses carry the
  messages. The Referee is a separate, distant body that wakes only after the Game. Bodies drift a little but keep
  their places.
- **Eight chapters:** the research question; Agent = Model + Harness; one Turn; when it goes wrong (Illegal move
  attempts, Malformed tool calls, Forfeit, and a Provider failure that is not charged to the Agent); a whole Game and
  its colour-swapped pair; the Referee; from Games to a Rating; the software underneath.
- **"Scoring" is shown as three separate things:** the Evaluation of a position, the quality of a Move, the Rating of
  an Agent.
- **The example Game is illustrative,** in the prototype and in the final page, and labelled so on screen.
- **English,** like the rest of the app, with all of the page's text in one file so that a Serbian version can be added
  without touching the animation.

**Why:**

- **The picture is the definition.** `CONTEXT.md` defines a Harness as everything *around* a Model. An orbit shows that
  literally, and changing an orbit while the star stays the same is RQ2 in one image.
- **Neurons would mislead.** A glowing neural network suggests the page shows the inside of a Model. KingsTurn never
  looks inside one: it sees only what goes in and what comes out.
- **A tour, because a free map has no first step;** exploring, because a fixed sequence of slides is not what makes
  someone curious. Fixed places let the reader learn the map.
- **The software comes last** because it makes sense only once the reader knows what it is for.
- **An illustrative Game can show everything in a few Turns:** each Tool, each kind of failure and a clear blunder. No
  single real Game does. The only real Game recorded so far (#69) used `submit_move` alone.

**Rejected:** a force-directed cloud of floating points (nothing keeps its place, so nothing can be learned); slides
alone; a replay of a real Game; a page outside the sign-in for now (it needs no data, so it can be published
separately later).

**Limit:** the page is an explanation, not evidence. No number from its example Game may be cited in the thesis.

### 34.1 How it is shown, and the two prototypes

**Status:** decided by the owner on 2026-12-17, second round, and built. The owner used both and chose **3D**, but
rejected the picture itself (§34.2).

**Question:** Is the scene flat or truly 3D, what can the reader do in it, and how true is what it shows?

**Decision:**

- **Two prototypes decide flat or 3D,** each in light and dark: one flat with depth (tilted orbits, a slower star field
  behind, a camera that pans and zooms), one in true 3D (a camera that also turns). Both had the same chapters, words
  and toys, so only the scene differed. Their code is not in the repository: the owner dropped it with the picture.
- **Seven toys, one per chapter after the first:** change the AI setup and see what the Model is sent; play one Turn
  seeing only what the Model sees; cause each kind of failure; swap the colours; drag a position's Evaluation before
  and after a Move; add Games and watch the Rating's interval shrink; stop the Game runner during a Game.
- **Three depths of text:** a caption of one or two sentences per step; a card for each body (what it is, why it exists,
  why it is built this way); "Technical details" with the real prompt, message or formula, closed at first.
- **Only the Moves and the Model's words are invented.** Prompts, Tool answers, limits, formulas and Evaluations are
  the true ones, produced by KingsTurn's own code and Referee. In the final page a test fails when the code changes
  and the page does not.
- **Both themes.** Dark is a night sky: light on purple-blue. Light is a **printed star chart**: saturated ink on
  off-white, with rays and outlines where dark has glow.
- **"AI setup" on screen,** introduced once as "called the *harness* in the thesis".
- **The tab is "How it works",** last in the top bar, at `/how-it-works`. Each step has its own address. No sound. Reduced
  motion stops the flying and drifting. Laptop size and up.

**Why:**

- **Both scenes are built because the trade-off is about feel.** 3D is more impressive; flat keeps labels upright and
  apart, and needs no large library. Reading about it does not settle that.
- **A toy makes the point a caption can only state:** choosing a Move from a line of text shows why Illegal move
  attempts happen.
- **Light cannot be the dark scene with its colours swapped.** Glow adds light, and on white there is none to add.
  Ink takes light away, so the same stars become strong colour on paper, as astronomers' printed charts show them.

**Rejected:** a scene that is always dark (proposed by Claude; the owner wants both themes); toys in every step; facts
written by hand.

### 34.2 One decision followed from start to finish

**Status:** the direction was decided by the owner on 2026-12-17, after using the first prototype. The picture that
carries it (the chess pieces) was Claude's proposal; the owner accepted it on 2026-12-18, after seeing the Queen (§34.3).

**Question:** The first prototype showed two Models as stars, their Harness in orbit, a chessboard and a Referee. The
owner found it cluttered, not professional, and about the wrong thing. What should the page show?

**Decision (the owner's):**

- **The subject is how a Model decides, not the Game:** what it is given, what a prompt does, which Tools it uses and
  where they get their information, then how a decision becomes a Move and how the Referee is triggered.
- **One shiny point is followed through the whole flow.** It moves through a visible channel from one architectural whole
  to the next, and inside each whole the reader sees, step by step, how the data is worked on.
- **The reader moves it:** next and previous move the point; clicking a part opens its explanation; panning out shows all
  wholes and lets the reader enter another one. The point does not stay where it stopped: in the newly chosen whole it
  stands at the **entry gate**. Reset puts it back at the beginning.
- **3D only, cinematic, and polished,** with any library that helps. Both themes stay (§34.1).
- **No stars and no orbits.** The objects must fit the theme of the thesis.

**Proposal (Claude's, to be judged):**

- **Six wholes, six chess pieces** floating in space. Closed, each is a polished piece with light in its seams; entered, its
  slices move apart like an exploded product view, and the work is visible in the gaps.

  | Piece | Whole | Why this piece |
  | --- | --- | --- |
  | Pawn | the position becomes text (Turn message) | every Turn starts small |
  | Bishop | the Harness puts the prompt together | the adviser |
  | Queen | the Model | the strongest piece |
  | Knight | the Tools | it jumps out and comes back, as a Tool call does |
  | Rook | the rules, the board and the record | a castle gate: only legal Moves pass |
  | King | the Referee | a fallen king ends a Game, and the Referee starts only after the end |

- **The point passes through the Queen more than once,** because the Agent loop does: a Tool call goes to the Knight and
  its result comes back, until a Move is submitted.
- **Two colours for data:** blue is text on its way to the Model, orange is text the Model wrote. Green is the Referee.
- **Dark uses the black set, light the white set.**

**Why:**

- **The first prototype was arranged around things:** two players, a board, a Referee. How a Move comes about was one
  chapter of eight. Following one point makes the order of events the structure of the page.
- **An exploded view shows the inside without clutter:** one part is in focus at a time, and the closed pieces are calm.
- **The Agent loop becomes visible** as a path the reader travels, which a list of components cannot show.

**Rejected by the owner:** the stars and orbits; the flat version; the Game as the subject. With them go the toys of
§34.1 and the chapters about Game pairs, Ratings and the software: the wholes name the program they run in instead.

**The example Turn,** checked on 2026-12-17 with KingsTurn's own Tools and Referee (Stockfish 15.1, Referee settings v1),
so that the page can show true numbers for an invented Game:

- After 1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 it is White's fifth Move, with 35 legal Moves. The Agent lists them, tries
  Nxe5 and submits it.
- Nxe5 is the Referee's top Move (+1.65; the next best is d4, +1.03), so its class is Best. The Referee expects
  5... dxe5 6. Qxg4.
- The Game ends 5... Bxd1 (a Blunder) 6. Bxf7+ Ke7 7. Nd5#. Accuracy: White 96.7, Black 76.8. On the way Black can try
  Kxf7, which is refused: "Kxf7 is not a legal move: it would leave your king in check."

**What the data already shows:** GPT-4.1 mini does not read the position piece by piece. Its tokenizer (`o200k_base`,
read with the `gpt-tokenizer` package) splits the example FEN, `rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R`,
into `rn`, `1`, `q`, `k`, `bn`, `r`, … and fuses others (`BQ`, `/R`, `PPP`), so single pieces are not separate units of
its input. This is worth a paragraph in the thesis where Illegal move attempts are discussed; it is a property of the
tokenizer, not evidence of a cause.

### 34.3 The second prototype: one whole first, the Queen

**Status:** built on 2026-12-17, accepted by the owner on 2026-12-18 (with the changes of §34.4). The owner asked to see
one piece, closed and opened, in its space and in both themes, before the other five are built. The prototype is
`docs/thesis/prototypes/2026-12-how-it-works-prototype.html` (one file, opened with a double-click); its sources and the
scripts that produce its real texts are in `docs/thesis/prototypes/how-it-works/`.

**Decision (the owner's):**

- **Matte pieces, not shiny.** No polish and no reflections; the light in the seams stays. This replaces "polished" in
  §34.2.
- **The black set in both themes.** The light theme also uses black pieces. This replaces "dark uses the black set, light
  the white set" in §34.2.
- **What a whole shows, in order:** the position becomes a FEN and a short Turn message (Pawn); instructions, how to ask
  for a Tool, the Tools on offer and the Turn message become one prompt (Bishop); the text is cut into tokens, weighed in
  layers and written piece by piece, with the note that KingsTurn cannot see inside and that this is how such Models work
  in general (Queen); the request is checked, the Tool chosen, its facts come only from the rules of chess and this Game,
  and the answer goes back, then one more quick round trip and the decision (Knight); the move is still text, is checked,
  a refusal goes back and too many lose the Game, then the piece moves and everything is recorded (Rook); the Referee
  sleeps until the Game is over, then checks every position, the cost of each Move, its class and the Accuracy, and the
  Players never hear it (King). **Each whole names the real program it runs in.**
- **How the reader uses it:** next and previous (and the arrow keys) move the point; clicking a part explains it (what it
  is, why it exists, why it is built this way, "Technical details" closed at first); the reader can pan out at any time
  and enter another whole, where the point waits at the entry gate; reset; the panel always shows what the point carries,
  as real text, and what the step changed.
- **Look and limits:** a full cinematic experience (opening sequence, film-like camera, light, atmosphere); offline, no
  database, no API; laptop size and up, keyboard, reduced motion; full quality on a strong graphics card and an automatic
  lighter mode on integrated graphics; real prompts, Tool answers, limits and Evaluations, and no paid model calls.
- **The Illegal move attempt limit is the code's, 3** (`TurnBudget.max_illegal_move_attempts`, also in the starting
  values). §7 here, `experiments.md` and the first-real-game guide give 5; §34.5 says why, and what the owner has to
  decide.

**Proposal (Claude's, built, to be judged):**

- **The Queen first.** The Model is the hardest whole to show honestly; if its inside reads, the other wholes follow the
  same pattern (a lathe profile, cuts, stations in the gaps).
- **The Queen's inside is three stations in three gaps:** cut into tokens (the Turn message's 83 real `o200k_base` tokens,
  711 with the system prompt), weighed in layers (no numbers, labelled "in general"), written piece by piece (the real token
  boundaries of an invented reply, ending where generation stops, at `</tool_call>`).
- **The cuts follow the piece's own joints** (foot, collar, neck), so the closed piece looks whole and each seam sits where
  a turned piece would be joined.
- **The example AI setup is real:** the starting values (neutral prompt, `text` protocol) with the `calculate` Tools, the
  ones the example Turn uses. Its system prompt as sent is 2,469 characters, 628 tokens.
- **A studio light that turns with the camera** (a key light above, two rims behind), so a matte black piece keeps its form
  from every side. The light theme has no glow at all (bloom off): seams, chips and channels are ink.
- **One file, no network:** three.js r187 bundled with esbuild, the app's fonts embedded. The real texts come from
  `real_turn.py`, run in the `api` container with KingsTurn's own Tools, parser and `StockfishReferee`, and from
  `tokens.mjs` (`gpt-tokenizer`).
- **The lighter mode** is chosen from the graphics adapter's name (Intel, AMD's integrated "Radeon Graphics", software
  renderers), and elsewhere after two 3-second windows below 40 frames per second: pixel ratio 1, no multisampling, no
  shadows, half-resolution bloom, a plain material, less dust and no glass blur. Measured on the owner's GTX 1650 SUPER at
  1440×900: full quality 1.4–2.6 ms of rendering per frame and a steady 60 frames per second, the lighter mode 0.9–2.2 ms.
It has not yet been run on integrated graphics.

**Why:** the brief asked for one piece to be judged before five more are built on it; the stations make "what a prompt
does" visible without showing anything KingsTurn cannot see.

**Rejected while building:** a light shaft (it read as a laser line across the scene); a real shadow on the floor (it fell
beside a floating piece; a soft contact shadow stays); bright dust (it read as stars); bars of probabilities for the next
token (they would be invented numbers, which §34.1 forbids); one draw call per token chip (3 ms per frame, now one per
ribbon).

**Checked against the code on 2026-12-17** (Stockfish 15.1, Referee settings v1): every number of §34.2's example Turn
holds. `get_legal_moves` lists 35 moves; Nxe5 is Best (+1.65, d4 +1.03); Bxd1 is a Blunder; Bxf7+ and Nd5# are Great;
Accuracy White 96.7, Black 76.8; Kxf7 is answered "Illegal move: Kxf7 is not a legal move: it would leave your king in
check."

### 34.4 The opened Queen, made clearer

**Status:** decided by the owner on 2026-12-17 after seeing the pictures of §34.3, and built the same day. The closed
piece was accepted as it is; the changes are inside the opened piece.

**Decision (the owner's):**

- **Nothing glows over the text.** The point of light hid the tokens behind it, so it is not shown while a station shows
  its work: at a station the point *is* that work, and it comes back when it moves on to the next. The thin beam of light
  that ran through the middle of the gaps is gone as well.
- **Tokens are plain text on a solid chip, like the app's badge** ("Prototype · the Queen only"): a solid pill, a thin
  edge in the data's colour (blue to the Model, orange from it), white text in dark and near-black text in light. Nothing
  on a chip glows; only light sources do (the seams, the point, the sockets, the channels).
- **"Weighed in layers" must show what a weight is,** not a stack of discs that reads as a cylinder.

**Proposal (Claude's, built, to be judged):**

- **The weights station is a sum on three plates:** *Token numbers* (the last 6 tokens of the Turn message, 8 numbers
  each) × *Weights · layer 1* ("learned in training, never changed") = *New numbers* ("numbers × weights, added up").
  The new numbers are written one at a time; for each, the token's row and the weights' column it comes from are
  outlined, which is the multiplication itself. Then the new numbers become the next layer's input and the count goes
  on (layer 2, 3, …), with two blank plates behind the weights for the layers to come. A caption says the values are
  shades, not real values: KingsTurn cannot see GPT-4.1 mini's weights. No digits are shown, so no number is invented
  (§34.1).
- **The card of the station says it in words:** a layer holds a table of weights fixed in training; each new number is
  a token's numbers times one column of weights, added up; in each layer every token also takes in the tokens before it
  (attention).
- **The ribbons stand in front of the piece on a flatter arc,** so every chip faces the reader, and **in a close-up only
  the station being explained is shown**; "Look inside" shows all three.

**Why:** a weight is easiest to grasp as a number in a table that multiplies another number; showing the multiplication
cell by cell makes "weighed" literal. Showing the operation without values keeps the page within what KingsTurn knows.

**Rejected:** the stack of glowing discs with dots and lines (it said "something happens" but not what); digits in the
cells (they would be invented); keeping the point at the station but dimmer (anything bright behind text costs
legibility).

**Measured** on the owner's GTX 1650 SUPER at 1440×900, full quality: 2.0–3.0 ms of rendering per frame in every step and
in "Look inside", 59–60 frames per second through the whole sequence.

### 34.5 The whole page, specified

**Status:** decided on 2026-12-18. The owner accepted the prototype with the Queen alone and does not need to see the other
five pieces before they are built. The page is specified in [`how-it-works-page.md`](how-it-works-page.md), the source for
its spec and tickets. The choices marked **[C]** there are Claude's and open to the owner's veto (its section 21).

**Question:** One piece of six is proven. How is the rest of the page written down so that a spec, its tickets and the
agents that build them have nothing left to guess?

**Decision:**

- **One design document with stable section numbers,** which issues cite. It holds the 31 steps with their final words, what
  the point carries in each, the 29 explanation cards, the shapes and places of the six pieces, the channels, the camera,
  the 17 plates, both themes, timing, quality modes, data, code structure, tests and suggested tickets.
- **Reference files instead of a second prototype** (`docs/thesis/prototypes/how-it-works/reference/`): the words, the
  geometry, the drawing code of the plates, the example Turn's data, and pictures of all of it.
- **The page tells the whole story in words first.** Without WebGL 2, or in a window under 1024×640, it has no picture and
  loses no content. The first tickets build exactly that, so the page is useful before the second piece is drawn.
- **The example's facts are generated from KingsTurn's own code into committed files,** and CI fails when they are stale, as
  with the API contract (ADR-0030). One more test compares every number typed in the page's words with them.
- **The Referee's lines are recorded input:** CI has another Stockfish version, so classes, costs and Accuracy are
  recomputed from the recorded lines of Stockfish 15.1.
- **Only the current piece is drawn in the tour,** two on the way between them. During the round trip the Queen and the
  Knight stand side by side, closed, and light runs through their seams.
- **The camera frames a box, not a distance,** so every step fits the space the panels leave free at any window size.
- **Plain three.js in a chunk of its own,** behind one interface that the page's tests replace.

**Why:**

- **Issues cannot carry this.** They should hold no file paths or code, because those go stale, and no issue has room for 31
  steps and six shapes. A document in the repository can be cited by section and changed in a reviewed PR.
- **Numbers that nobody has seen drawn are guesses.** The five pieces and all plates were therefore drawn in a scratch page,
  the plates and the view of all six in both themes, with samples at three other window sizes. It corrected the plan: at the planned 11 units apart the six pieces were tiny, so
  they stand 5.4 apart; fixed camera distances cut plates off on small windows; two plates overflowed; a dithered fade
  looked like television noise on a black piece.
- **Words before pictures** gives a page that can be judged early, works on every machine, and can be tested without a
  graphics card.

**Rejected:** building the other five pieces in the prototype (the owner: not needed); putting the details into the issues;
react-three-fiber (one scene with its own clock gains nothing from React's); tests that compare pictures pixel by pixel.

**Open:**

- The movement between pieces, the opening sequence with six pieces and any run on integrated graphics have not been tried.
- **The limit of Illegal move attempts.** The page shows the code's 3. The 5 in the documents is not a slip: §7 records the
  owner's decision of 2026-12-06 to raise the default, but only `native-bare-v2` got it; `TurnBudget` and the starting
  values still say 3. The owner decides which of the two is corrected.

### 34.6 How the example's facts are made

**Status:** decided on 2026-12-18 while building them (#292). This section adds how they are built to design 16 of
[`how-it-works-page.md`](how-it-works-page.md), which says what they hold.

**Question:** The page's numbers and texts must come from KingsTurn's code (§34.5). Where does the generator live, and how
does it stay honest with the two things that are invented: the Model's answers and nothing else?

**Decision:**

- **The generator is a module of the backend package, `kingsturn.example_turn`,** run with
  `python -m kingsturn.example_turn <file>`, not a script in `scripts/` like the API contract's. The local `api` container
  sees only `backend/`, and its test must pass there. Like `composition.py` it sits outside the three layers, because it
  wires the in-process MCP Tool server to the Agent loop.
- **The Turn is played by `play_turn` itself** with a scripted `ModelClient` that returns the three answers: the requests
  on the page are the requests the Agent loop built, message for message.
- **The broken request and the call to `best_move` are derived from the third answer** (a brace removed; the Tool's name
  replaced) and each is played as the first reply of a Turn. Their answers are the Agent loop's, so the only scripted texts
  stay the three answers.
- **The Referee's lines are an input file in the package** (`referee_lines.json`): for each of the Game's 14 positions its
  FEN and the recorded moves by name with their Evaluations, plus the engine and settings. The generator replays the Game,
  refuses a position that differs, a move that is not legal there, or settings other than Referee settings v1, and judges
  every Move with `judge_move` and `totals`. The final position (mate) has no lines; it is judged as `GameEvaluator` judges
  a finished position, mate 0.
- **The class limits are read from the move quality code:** its loss thresholds became a public constant,
  `LOSS_THRESHOLDS`, unchanged in value.
- **Numbers are rounded** (Winning chances and loss to 4 decimals, a Move's Accuracy to 2, a side's totals to 1), so the
  file is the same bytes on every machine and CI can compare it.
- **The token script is TypeScript** (`frontend/scripts/example-tokens.ts`), run by Node's type stripping, and shares the
  page's types; a frontend test checks that both files have exactly those shapes, so the typed import is true.

**Why:** a generator that the container cannot run would leave the backend test green on the host only. Playing the Turn
through `play_turn` instead of calling the parser and the Tools one by one, as the draft did, means a change in how the
loop builds its messages reaches the page too.

**Rejected:** a script in `scripts/` (the container does not see it); the test suite's `FakeReferee` (it lives in the tests
and knows nothing of recorded positions); typing the class limits into the page's data; unrounded floats (a last digit
can differ between platforms' maths libraries).

### 34.7 The page in words: what building it corrected

**Status:** decided on 2026-12-18 while building the Queen's steps in words (#293). Design 3.2 and 3.5 of
[`how-it-works-page.md`](how-it-works-page.md) are corrected to match.

**Question:** Some of Claude's settled values ([C]) did not hold on screen or left a gap. What replaces them?

**Decision:**

- **The top bar's page names hide below 1280 px, not 1152 px.** Measured in the browser at 1152 px, the bar's row needs
  1,157 px while the Game queue is idle (the design's count of 1,145 px left out 12 px), and the page in words is taller
  than the window, so its scroll bar takes 15 px: the bar scrolled sideways by 20 px. A first fix to 1184 px failed in CI,
  where earlier browser tests had left the queue busy: its status in the bar ("Stopped · 12 queued", the widest) makes the
  row 1,255 px. With the scroll bar that is 1,270 px, so the border is 1280 px (80rem), and the names show on a 1280 px
  window with 10 px to spare. At 1279 px they hide and stay the links' names for screen readers. The browser test serves the
  widest queue status itself and checks both widths, adding a scroll bar to the bar's measured width because headless
  Chromium hides scroll bars.
- **An open card does not cover the words.** In the text-only layout from 1024 px up, the card stands at the right edge as
  designed, and the panel and the transport are centred in the space left of it. Below 1024 px the card takes the place and
  shape of the app's sheet (the Game viewer's drawer: under the top bar, at the right edge, rounded on the left, at most
  94% of the window) and lies over the page. It stays the page's own card rather than the sheet component, so that the
  focus and Esc behave the same at every width (design 5, 7.1).
- **Previous and Next say they are disabled at the ends (`aria-disabled`) instead of being disabled.** A disabled button
  drops the keyboard focus to the page, so the reader who pressed Next onto the last step would lose it; design 18 keeps
  the focus on Next while the reader steps. They look disabled and do nothing.
- **The data's colours are theme tokens of the app** (`--data-to`, `--data-by`, and the chips' edges and fills), with the
  prototype's panel colours for text and design 13's for the chips, so the React parts keep the rule "tokens only, no raw
  colours" (design 17.3).
- **The tour's steps live in code, their words in the words file.** The tour holds each step's id, number, piece, colour and
  card; the words file holds what the reader reads. The words file types its keys by the tour's ids, so a step without
  words, or words without a step, does not compile.

**Why:** a bar that scrolls sideways is noticed at once; tightening the bar's spacing instead would change the look the
owner accepted with Final mix (§33), and the queue's status changes width while the reader looks. Between 1024 and
1279 px the bar shows icons only, as it did below 1024 px before, with every name kept for screen readers and as a tooltip. A card over the words would hide what
it explains, which design 7.1 forbids for the picture.

**Rejected:** narrower gaps in the bar to keep 1152 px (a tight fit that a longer queue status or another font breaks
again); a border that only fits an idle queue (1184 px; it broke as soon as the queue was busy); shortening the queue's
status in the bar (its words were settled with Final mix); keeping 1152 px and letting the bar scroll (design 3.2's own
promise); laying the card over the panel in the
text-only layout.

### 34.8 The page in words: position, setup and tools

**Status:** decided on 2026-12-20 while building steps 1.0 to 2.4 and 4.0 to 4.7 in words (#294). Design 6.1 of
[`how-it-works-page.md`](how-it-works-page.md) points here.

**Question:** Design 6 and 7.3 name the blocks each step carries and what each card's "Technical details" hold, but not
every word around them or every small form. What fills those gaps?

**Decision:**

- **A folded message shows its first five words**, then "…", and its tokens at the right ("628 tokens"). Five words name
  the message without wrapping in the panel's width.
- **The system message's parts are named as on the plate `prompt`:** "Instructions", "How to ask", "Seven tools". The
  same names stand on the folded parts of steps 2.2 and 2.3 and the rows of step 2.4, so the reader meets one name per
  part.
- **A tool's plain name comes from the app's one list** (`shared/lib/toolNames.ts`, "List legal moves"), the same words
  as the reference's, so the page and the rest of the app cannot drift apart.
- **The model's answers are shown as they came back** (steps 4.0, 4.5, 4.7): without `</tool_call>`, which the provider
  leaves out (the card `writing` says so). The tool's answer of step 4.4 is shown as the conversation holds it, between
  its `<tool_result>` tags, as design 6.5 asks.
- **A conversation is a list named by its size** ("4 messages", "6 messages") for screen readers, and steps 4.5 and 4.7
  give the tokens it adds up to under it ("867 tokens", "1,121 tokens").
- **The words around the real texts of the cards** (column names such as "Model call", "Tokens sent", "Value" and
  "Meaning"; small headings such as "A broken request" and "What it is answered") are written in the words file beside the
  others. The tool calls' arguments are shown as compact JSON (`{}`, `{"move":"Nxe5"}`), and the card `tools` shows the
  first line of each answer.
- **The words-agree-with-the-facts test covers every number of the new words** (design 16.4): the move number as "fifth",
  the 70 characters, the four blanks, the three sentences, the seven tools and six that look, 711, 867 and 1,121 tokens,
  35 legal moves and 38 replies, 2, 4 and 6 messages, the third unreadable request and 15 model calls. Counts that the
  words write as words ("four", "third") are compared through a list of number words.

**Why:** each choice keeps one rule of design 6: real texts come from the facts, the words file holds every other word,
and a reader can follow what a step added. None changes what the design shows.

**Rejected:** folding a message to its first line (the system message's first line is a whole sentence and the turn
message's first line the whole FEN, too wide for the panel); naming the parts differently in the panel and on the plate;
adding `</tool_call>` back to the answers in the panel (it would show text that the model did not write).

### 34.9 The page in words: rules and referee

**Status:** decided on 2026-12-21 while building steps 5.0 to 6.3 in words (#295). Design 6.1 and 6.7 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** Design 6.6, 6.7 and 7.3 say what the Rook's and the King's steps carry and what their cards hold, and that a
class is shown "as the app's badge". The app has no such badge, and some formats and words are not fixed. What fills
those gaps?

**Decision:**

- **The class badge is new and the page's own:** a pill on the class's colour (`--move-*`) with its text colour
  (`--on-move-*`), holding the shared symbol and word ("★ best", "?? blunder"; Good has no symbol, so "good"). It is built
  from `shared/lib/moveClasses.ts`; the Game viewer's `ClassMark` is not imported, because it would pull the board and
  chart libraries into the page's chunk.
- **Every Evaluation is written from White's side**, also in the cards' "second best" column: "+0.36", "mate in 2", with
  the minus sign "−" (not the hyphen) when Black stands better, and "−mate in 2" if Black mates. A move is written with its
  number, "5. Nxe5" or "5... Bxd1".
- **Numbers:** costs with two decimals and never below 0.00 (the facts hold −0.0018 for 1... e5); winning chances, which
  design 7.3 gives from the mover's side, signed with two decimals ("+0.07", "−1.00"); a move's and a side's accuracy and
  the average centipawn loss with one decimal ("97.8", "96.7", "168.8").
- **Green text** for the referee's steps: design 13's green for the point, darkened in the light theme to 5.3:1 on white
  (`#1a7a50`) and lightened in the dark one (`#8ee3b9`), as the blue and orange text colours were.
- **Step 6.0 builds up only after Next:** the moves after Nxe5 appear 700 ms apart and then "1-0, checkmate", when the
  reader pressed Next and the system allows motion. An address, Previous, the map and reduced motion show it whole, as
  every other step's final state (design 3.1, 11.3, 11.4).
- **The record's counts are worked out from the tool calls**: illegal tries are the `submit_move` calls that were not
  accepted, unreadable requests the calls marked not valid. The facts have no separate counters, and adding them would only
  repeat what the calls say.
- **The words-agree-with-the-facts test is a function of the facts** (design 16.4, 16.5): it builds its list of texts and
  the phrases each must contain from whatever facts it is given. A test gives it facts with the limit of illegal tries
  raised to 5 and checks that it names exactly the two texts of design 16.5 that exist so far: the caption of step 5.2 and
  the card `refused`. The plate's foot line comes with the King's and Rook's plates.

**Why:** each choice keeps a rule the design already has: real numbers from the facts, the app's class colours and
symbols (design 13), the final state wherever there is no travel, and one comparison that names what to edit.

**Rejected:** importing the Game viewer's mark (the chunk rule of design 3.4); showing the Evaluation from the mover's
side in the tables (the signs would flip from row to row); a separate counter of illegal tries in the facts; animating step
6.0 also when it is reached by an address (design 3.1 opens every address in its final state).

### 34.10 A place for the picture

**Status:** decided on 2026-12-21 while building the empty space behind the panel (#296). Design 3.3 to 3.5, 17 and 19
of [`how-it-works-page.md`](how-it-works-page.md) point here; the choice of plain three.js is
[ADR-0038](../adr/0038-the-how-it-works-scene-is-plain-three-js-in-its-own-chunk.md).

**Question:** design 17.2 fixes the scene's interface, and design 3.5 when the page is text only. Building them raised
smaller questions the design leaves open: where the check for WebGL 2 sits, how a test sees a window size, how the page
knows the picture is at rest, what an empty step frames, and how the scene's chunk stays out of the page's chunk.

**Decision:**

- **The check for WebGL 2 is the factory's.** `createScene` throws `SceneUnsupportedError` without it, and any other
  failure is "stopped working". jsdom has no WebGL 2, so the real factory gives text only there, and a fake factory
  draws "a picture" in a test (design 19.1).
- **The window's size is a media query** (`(width >= 64rem) and (height >= 40rem)`, the app's `fit` variant), not a
  resize listener on `innerWidth`. The tests' stand-in for `matchMedia` gained `setWindowSize`; until a test calls it,
  no size query matches, so every older test stays in the text-only layout.
- **A failure is final until the page is left.** A window that grows after a failure stays text only; one that was
  only too small gets the picture when it grows, on a new canvas, and shows the current step at once.
- **The page marks its picture** with `data-picture` on its root: `loading` until a scene exists, `moving` after each
  `show`, `still` once the scene calls `rest` for the current step. The browser tests wait on `still`.
- **An empty step frames the place of its piece.** The camera looks at where the step's piece will stand (design 8.1)
  with the "Closed" framing's angles and a fixed distance; the dust and the light rig follow it. The distance gives way
  to the fit rule with the Queen (#297). The ground has no pool of light and no contact shadow, which belong to a visible
  piece (design 8.5).
- **The reduced-motion pill starts from the system's setting** and, once pressed, keeps the reader's choice until the
  page is left. It also decides how the panel reaches a step.
- **The scene's chunk takes only its own modules.** Its Rolldown group does not pull in its dependencies, or the
  page's `tour.ts` and `sceneContract.ts`, which the scene imports, would land in the scene chunk and the page would
  import it up front.
- **A failure is logged** with `console.error` before the page says "stopped working": the reader gets the line, a
  developer the cause.

**Why:** each keeps a rule of the design (words never wait, text only loses nothing, tests replace only the factory)
with the least machinery; a media query is what the CSS already uses for the same size.

**Rejected:** checking WebGL 2 in the page (a fake could never draw in jsdom); measuring the canvas with a
`ResizeObserver` (jsdom lacks it, and the window is the canvas's size by design 3.3); retrying the scene after a
failure (a broken driver would fail again and again); a pool of light under a piece that is not there.

### 34.11 The closed Queen

**Status:** decided on 2026-12-21 while drawing the first piece (#297). Design 4.5, 7.1, 8, 9, 10 and 13 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** the design fixes the Queen's shape, light, label and the fit rule. Building them raised smaller questions:
where the fit rule and the 360 px rule of design 7.1 live, who writes the label and who decides that it shows, how fast
the picture makes room for a card, when a piece fades in or out on a step that is not a travel, and how a browser test
can tell that the Queen is drawn without looking inside the scene.

**Decision:**

- **The fit rule is one pure module beside the scene's interface** (`fit.ts`): `freeArea` (design 10.1 with the 360 px
  rule of 7.1) and `fit` (scale, distance, the middle of the free area). The page sends the scene the free area it
  computes, so the scene never knows about cards; the scene turns each framing's box into a distance. The framings are a
  table (`scene/framings.ts`, so far "Closed"), and the test runs over every row, piece and window of design 19.3.
- **The label is the page's, its place the scene's.** The page writes the label of the current step's piece into the
  layer the scene was given, after the panel and before the transport, so the tab order is that of design 18. It starts
  hidden. The scene shows it only for a piece it has built, places it and fades it with the piece; a hidden label has
  `visibility: hidden`, so it is out of the tab order and the accessibility tree.
- **The label's words are design 4.5's table**, with the comma at the end of the first line, as in the prototype's
  pictures 01 and 06; the reference words had none.
- **The picture makes room in 0.52 s** with the film ease, as long as the card takes to slide in (design 4.3); a new
  window size is framed at once (design 14.3), and so is everything under reduced motion.
- **Pieces fade by the times of design 11.3** on Next (appear 1.0 to 1.6, go 3.4 to 4.0). On Previous and the map, which
  must reach the final state in 1.4, a piece appears from 0.8 to 1.4 and goes from 0 to 0.6. An address shows it at once.
- **The gates glow in the data's colours**, as in the prototype: the left entry gate blue (text on its way to the model),
  the exit orange (text the model wrote), four times as bright in the dark theme so the bloom catches them, plain in
  the light theme. The Queen's right gate comes with the round trip (design 20, ticket 11).
- **Steps 3.1 to 3.4 show her closed** with the "Closed" framing, and her label stays, until the next ticket opens her.
- **The browser test sees the Queen by difference:** the mean luminance of the middle of the free area at step 3.0
  against the same pixels at step 2.4, the Bishop's step, which is still the empty space. It must differ by more than 8
  of 255; with software WebGL it goes from 12 to 30 in the dark theme and from 227 to 62 in the light one. A mean
  ignores grain and dust; a share of changed pixels did not, because a lit black piece on a dark sky differs from it by
  little per pixel. It needs no picture to compare against and no look inside the scene (design 19).
- **Shadows between slices** come from the key light with a 2048 px map (design 14.1, full quality); the ground gets only
  the contact shadow and the pool of light under the visible piece.

**Why:** each keeps a rule of the design (the scene knows no React, cards or keyboard; tests replace only the factory and
look at no three.js object) with the least machinery.

**Rejected:** giving the scene both free areas so it applies the 360 px rule itself (it would have to know about cards);
the scene creating its own label elements (design 17.2 gives the words to the page); writing all six labels on every
step (five would always be hidden until the view of all six); comparing screenshots with stored pictures (they differ
by driver and design 19 forbids it).

### 34.12 The Queen opens

**Status:** decided on 2026-12-26 while opening the first piece (#298). Design 4.5, 10.2, 11.3 and 12.2 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** the design copies the opened Queen from the prototype. Building her raised what the prototype left open: which
of its framings hold in every window, what "readable at the smallest window" asks of the plates, what "Look inside" does to
a step whose work has not played yet, and how the panel and the picture write the same answer.

**Decision:**

- **One framing was wrong, the others were right.** "Request" (step 3.4) is now 6.4 × 4.6 instead of 7.1 × 5.2, a little
  lower: its chips were the smallest of all steps, and are now about 13% larger.
- **The plates' notes are larger and in two lines.** In the prototype's size they were 8 to 9 px high at 1024 × 640; design
  12.1 asks for 11 px on every other plate. The hollow `</tool_call>` chip got a fill at 75%: from the side it stands before
  the lit edge of a slice, which ran through its text.
- **"Look inside" is an overview.** It fits a piece 11.5 units high, so at 1024 × 640 the words on her stations are about
  4 px high. The pills name the stations, each step shows its own large enough to read, and the panel has every text.
- **The pills are fully opaque.** The prototype showed the ones of other steps at 60%, which takes their number under the
  contrast of 4.5:1 (design 18). The current one has a coloured edge and `aria-current` instead.
- **"Look inside" shows every station with its work done, and Next still plays the next step.** A station that was showing
  fades out and starts again, so step 3.3 is always written piece by piece when the reader reaches it by Next. The hollow
  chip belongs to step 3.4 and shows in "Look inside" only there.
- **"Look inside" works at every piece**, also at those not built yet, where the space stays empty as at their steps.
- **All gaps are lit in the colour of the step** (design 8.3). The prototype lit only the third gap in orange.
- **The scene counts, the panel follows.** The scene reports how many tokens are on its ribbon; until its first report after
  Next the panel shows none, so the whole answer never flashes up first. Without a picture, with reduced motion and on every
  way but Next the answer is all there.
- **What a view shows and when things move are two tables** (`scene/views.ts`, `scene/movement.ts`): the camera, the pieces
  and the stations each read their own column of design 11.3.

**Why:** the owner accepted the look of the prototype, so only what could not be read, or contradicts the design, was
changed.

**Rejected:** a wider free area at small windows (the panel needs its width); shorter notes (the words are final, design 6);
skipping the work of a station the reader saw in "Look inside" (step 3.3 would then show nothing being written).

### 34.13 The point, and a scene the reader can touch

**Status:** decided on 2026-12-26 while building them (#299). Design 5, 11.1 and 11.3 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** the design says what a click, a drag and the point do. It leaves open what "without travel" looks like for the
point, what a click hits when a part is a few pixels wide, and what a turned camera means for the views.

**Decision:**

- **Without travel the point goes out and comes back.** On Previous and the map it fades where it is and appears at its new
  place. In the prototype it flew backwards through the Queen, which tells the story in the wrong direction.
- **It waits 0.35 outside the gate, not 0.12.** The gate faces the Bishop, who stands a little nearer to the reader than in
  the prototype. At the prototype's distance the point lay over the foot and hid the gate's ring.
- **The trail follows the clock, not the frames.** It shows where the point was during the last 0.8 s, so it is as long on a
  slow machine, and after a jump there is none.
- **Small parts have a larger area to hit.** The point and the gates are 7 to 10 px wide; an invisible ball around each
  catches a click close to it.
- **Every change of view straightens the camera**, "Look inside" and Reset too. A turned camera would show the opened piece
  from a side that no framing was tried from. Reset now also works on step 1.0, where nothing else changes.
- **A press that moves less than 6 px is a click,** anything longer a drag, which never opens a card. The wheel with Ctrl
  stays the browser's zoom, which a reader with weak sight needs.
- **The tip is for the mouse only.** The canvas is hidden from screen readers, and the panel and the cards say the same.

**Why:** the reader follows one direction, from the board to the referee, and what they do on the picture must never lose
their place in it.

**Rejected:** a highlight on the part under the pointer, as the prototype had (the design asks only for the tip, and a
lighter Queen reads as another step); keeping the reader's turn across steps (design 5 rules it out).

**Corrected in #399:** the cards `channel` and `point` opened only with a pointer, against design 4.1 and rule R-14 of the
coding standards. The owner decided that the rule holds without an exception. The panel's heading "The point carries" now
opens the point's card, and that card has a button to the channel's. Both also work in the text-only layout, which had no
way to these two cards at all. Rejected: a list of all cards in the panel (it has no room at 1024 × 640), and focusable
parts in the picture (the canvas is hidden from screen readers, design 18).

### 34.14 The Pawn and its plates

**Status:** decided on 2026-12-26 while building them (#300). Design 8.3 and 12.1 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** seventeen of the twenty stations are plates. The design fixes how each looks and in which order its parts
appear. It leaves open how a flat drawing appears part by part, and which text on it is a fact and which is a word.

**Decision:**

- **A plate is a list of parts, each with the second it comes at.** The whole plate is drawn again on its canvas while parts
  still appear, and not at all once it is complete. A new plate is a new list; nothing else changes. On the owner's machine
  a frame of a moving plate takes the browser about 1.4 ms.
- **What the game decides comes from the facts, what explains it from the words.** The five fields of the FEN (`w`, `KQkq`,
  `-`, `0`, `5`) are cut out of the example's FEN; the reference drawing had typed them. Their meanings are words, and the
  test of design 16.4 compares the ones that say something about this game ("White to move", "no en passant").
- **The panel and the plate share how a position is written.** The numbered moves and the filled template come from one
  place, so the two cannot show different texts.
- **The exit of a piece has the colour of its channel.** It was orange at the Queen, because the model wrote what leaves her.
  Blue text leaves the Pawn.
- **Every plate is drawn once while the scene loads.** Drawn for the first time during the camera's flight, the first plate
  held the picture up for 50 ms; now it is about 25 ms, one or two frames.

**Why:** the next four pieces bring fourteen more plates, so what they share has to be right before they are built.

**Rejected:** one layer for each part (up to eight textures of the full size for a plate, for a fade of 0.3 s); a canvas kept
in the computer's own memory, which was tried and made every frame of a moving plate five times slower (7 ms); the pieces of
the app's playing board, which needs its library. The plates use the signs of the reference drawing, which the app's small
pictures of positions already had; both now read a FEN with the same code.

### 34.15 The Bishop, and the way from one piece to the next

**Status:** decided on 2026-12-27 while building them (#301). Design 8.4, 11.3 and 12.1 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** the movement between two pieces was the one part of the picture that nobody had tried (design 0). The design
gives its times as starting values. Do they work on screen, and what do two visible pieces change?

**Decision:**

- **The camera comes down with the closing piece.** An open piece is up to 13 units high and a closed one 5. With the
  design's times the camera waited until 0.8 at the height of the last plate, while the piece sank out of the picture: for
  about a second there was only sky, and the point was out of sight too. Now its height and distance follow the slices (0 to
  1.6) and the flight to the side keeps its time (0.8 to 4.0). A test holds the rule behind it: the point stays in the free
  area on its whole way.
- **The point and the tube follow one curve,** so the point runs inside its channel. Only at the two ends it leaves the
  middle line a little, to start above the crown and to stop outside the gate, where it also waits after an address.
- **In the light theme a channel is plain ink.** Its pulses are light, and nothing glows there (design 13). The prototype
  did the same.
- **The label comes when the point has arrived.** Design 9 allows none on the way; without this rule the label of the old
  piece came back as it closed.
- **Every visible piece has its own shadow and pool of light** (design 8.5). Before, the most visible piece had the only one.
- **One set of lights serves the gaps of all pieces.** three.js builds every shader again when the number of lights changes,
  so a piece that brings its own lights stops the picture when it appears. Two pieces are never open and visible at once.
- **Pieces and channels are drawn once while the scene loads,** like the plates (§34.14). Without it the first crossing stood
  still for 847 ms and 219 ms on the owner's machine; now its longest frame is 20 ms.
- **The texts on the plates `instructions` and `asking` are monospace** (#405). Design 12.1 says so for every real text, but
  its own reference drawing sets these two in Hanken Grotesk, and #301 followed the drawing. The owner chose the rule: one
  font marks the words the model really reads, on every plate and in the panel beside it. Monospace letters are wider, so
  `asking` went from 32 to 28 px.

**Why:** the reader follows one point through the whole story, so it must never leave their sight, least of all where one
piece hands over to the next.

**Rejected:** starting the whole camera flight at 0 (it still lags behind the falling piece, because the flight takes 4 s);
a stop at the closed old piece before the flight goes on (two movements where the reader made one step); leaving the lights
in the pieces and only making them dark (eleven lights in every shader, of which at most five shine).

### 34.16 The Knight, and a channel that is higher than the picture

**Status:** decided on 2026-12-27 while building him (#302). Design 8.3 and 11.3 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** the Knight is the first piece that is lower than the one before him. Does the movement of §34.15 still hold?

**Decision:**

- **The camera stays with the Queen until the point comes down.** This channel rises 0.9 above her, like the two before it
  above the taller of their pieces. On the way to a taller piece the next framing has room for that. The Knight's has not: the
  camera went down to him at once, and from about 0.8 to 2.2 seconds the point was outside the free area, for most of that time
  behind the top bar or above the window. Now height and distance go to
  the Queen's own closed framing first, and to the Knight's from there. The test of §34.15 covers this crossing too, and it
  was the test that found the error.
- **A gate has the colour of its channel.** So far every channel was blue, and so was every entry gate. The Knight's glows
  orange, because the text that arrives there was written by the model.
- **His exit is blue.** Two channels start there: the blue one back to the Queen and the orange one to the Rook. The ring
  shows the one the point takes first.
- **An entry gate stops glowing as its piece opens.** The Knight's first plate stands right above his gate, whose glow fell
  on its last line. Nothing glows over text (design 11.1, 12.1). The rule holds for every piece, so that all open ones look alike.
- **Steps 4.4 to 4.7 show the empty space until their own ticket** (#303). A lone Knight would say that the answer
  stays with him, which is the opposite of what these steps tell. "Look inside" opens him there all the same.
- **A second Next right after the first may lose the point for a moment.** From 3.3 over 3.4 to 4.0 within half a second, the
  point jumps to the crown, as design 5 asks, while the camera is still low: for about 0.7 s it is out of the free area.
  Accepted, because the reader who hurries has asked for the end of the way.

**Why:** the reader follows one point through the whole story, and its colour says who wrote the text.

**Rejected:** a longer rise half-way for every flight (the two crossings that already work would change too); a lower channel
(the design fixes its curve); an orange exit (the reader goes back to the Queen first).

### 34.17 The round trip: two pieces, two channels, one point

**Status:** decided on 2026-12-27 while building it (#303). Design 4.5, 9 and 11.3 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** the design fixes when the point passes and that a seam flares for 0.5 seconds. What does a flare look like, and
what happens to the point when the reader looks inside only one of the two pieces?

**Decision:**

- **A flare rises fast and falls slowly.** The three seams are passed within a quarter of a second, because the point is at
  its fastest in the middle of the piece. With a slow rise all three seemed to light up together; with 0.1 s up and 0.4 s
  down the reader sees them run upward. Each seam flares once per step and only on Next, which keeps the page
  within the three flashes per second of design 18.
- **In the light theme a flare shows by its thickness.** Nothing glows there. The seams at rest are already blue, so the
  first flare, which is blue too, could not be told by its colour alone. The ring becomes five times as high for a moment.
- **The point changes colour late.** What comes out of the Queen is not what went in: she read blue text and wrote orange
  text. The change happens inside her, and as late as it can: the trail has one colour, so what is left of it at
  the gate changes too, and by then it is faint.
- **"Look inside" takes the point away with the Queen.** In 4.4 and 4.6 it waits at her gate. She is not drawn while the
  reader looks into the Knight, and a point beside nothing would have to be explained.
- **A low window brings the labels closer to the feet.** At 1024 × 640 the 14 px of design 4.5 put the names behind
  the transport.

**Why:** these four steps carry the main idea of the thesis's Agent loop: the Model asks, a Tool answers, and the Model reads
everything again. The colours have to say who wrote the text at every moment.

**Rejected:** a slower or even pace through the piece, to spread the flares out (design 11.3 fixes the pace of the point); a
flare under reduced motion or on Previous, where nothing travels.

### 34.18 The Rook, and the way out of the pair

**Status:** decided on 2026-12-27 while building him (#304). Design 4.5 and 11.3 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** the point leaves the round trip for the Rook, so for a moment three pieces stand in the picture. What do the
two that stay behind do, and what happens to a name that is too long for its place?

**Decision:**

- **The Knight's seams flare in orange, all three.** In the round trip the first flare has the colour of the text that comes
  in and the others that of the text that goes out. Here both are the same text: the tool `submit_move` hands on what the
  model wrote and adds nothing.
- **The way out of the pair is a movement of its own.** The Knight is closed already, so nothing has to close first, and the
  camera needs no way over a taller piece: the framing of the pair has room for the top of the channel. The test that the
  point stays in sight covers this crossing too. From "Look inside" the Knight is open, and Next takes the ordinary way.
- **The knight on the board slides at an even pace, and the pawn stays until he arrives.** Design 11.3 makes the parts of a
  plate linear. The last picture is not worked out by the page: it is the position the facts give after the move.
- **The limit is drawn, not written.** The circles and "1 of 3" come from the AI setup's limit in the facts. The three texts
  that say "third" or "three" cannot follow by themselves, so the comparison of words and facts names them.
- **A long name takes two lines in a narrow or tall window.** The label may not leave the window, so at 1024 × 640 "The rules and the
  record" was pushed over the Rook's foot, where black letters on a black piece could not be read. A tall window draws him
  larger, so the same happened at 1440 × 1440.

**Why:** step 5.0 has to say that nothing has happened yet: four characters travel, in the model's colour, and no piece has
moved.

**Rejected:** a smaller name for the Rook only (one label unlike the others); an orange exit on the Knight for this step
(§34.16 gives the ring the colour of the way the point takes first, and it would change while he fades).

### 34.19 The King, who wakes when the game is over

**Status:** decided on 2026-12-27 while building him (#305). Design 11.3 of
[`how-it-works-page.md`](how-it-works-page.md) points here.

**Question:** the last piece has to show that the Referee does nothing while the Game is played. The moves appear in the panel,
the King stands in the picture, and each has a clock of its own. When exactly does he wake?

**Decision:**

- **He wakes when the result stands, not when the last move appears.** The last move comes at 2.8 s, while the point is still in
  the channel, and the result at 3.5 s, just after the point has arrived. So the reader sees three things in their order: the
  game ends, the text reaches him, he wakes.
- **Panel and picture take that time from one place.** It follows from the number of moves in the facts and the pace of the
  panel. The scene's clock can only fall behind the panel's on a slow machine, never run ahead, so he cannot wake early.
- **The point turns green in the channel.** It stays orange through the whole Rook, because what it carries there is the model's
  move. Outside, the finished game belongs to the Referee.
- **Asleep means 15% of a seam's light.** The reference picture shows white, fully lit seams, but the design's text wins. The
  picture draws light, and the eye sees 15% of it as more than half as bright on the screen; next to the glowing Rook he
  still reads as asleep.
- **A class on a plate is written with a capital** ("★ Best"), as the reference drawing has it, while the panel's table keeps the
  app's lower-case badge. The colours of both are the app's; a test compares them with the style sheet.

**Why:** that the Referee starts only after the last Move is what makes the measurement clean: nothing it finds can reach the
Agents. It is the one claim of this step, so the picture has to show it and not only say it.

**Rejected:** waking with the last move at 2.8 s (the point would arrive at a King who is awake already, without a cause); an
event from the panel to the scene (the scene would depend on a component that a text-only page also shows, and an address or
reduced motion would need a second way).

### 34.20 All six pieces, a view that belongs to no step

**Status:** decided on 2026-12-27 while building the view (#306). Design 4.5, 9 and 11.3 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** the tour shows one piece at a time, so a reader can lose the whole. "All six pieces" gives it back from any step.
What does the picture show there, and how does it come and go without losing the reader?

**Decision:**

- **The point is not there.** It says "here is the text now", and this view is about the parts, not about a moment. It appears
  when a piece is entered, at its gate, so the reader sees where the story goes on.
- **Free area and light belong to the camera's framing.** The view has no panel, so the picture may use the whole window, and
  its lights are stronger. Both change in step with the flight. If the page sent the new area by itself, the picture would
  slide sideways in half a second while the camera was still on its way.
- **The shadows reach the whole row.** They were made for one or two pieces; the Pawn and the King would have stood outside them
  and looked flatter than the others.
- **A sleeping King wakes in sight.** Entered from here, or left at step 6.0 before the game was over, he takes 1.2 s. Design 6.7 has him awake at once on every way but Next, because until now he was out of
  sight before. Here he stands in the picture asleep, and his light would jump.
- **A click on a channel opens its card,** as in every other view, and only pieces and labels enter. The card lies over the
  picture, which stays where it is.
- **Next leads back.** It keeps its place and its key and reads "Back to the tour", so the focus never moves. What does
  nothing here is disabled and keeps the focus too.

**Why:** the six wholes and the ways between them are the answer to "what is around the model?", which is the harness of this
thesis in one picture.

**Rejected:** the point at the piece of the step the reader left (a light at one piece of six reads as a choice made for the
reader); the free area sent by the page for this view (see above); staying in this view when the window becomes too small and
showing it again later (the text-only page has no such view, so its address would name something that is not on the screen).

### 34.21 The opening sequence, looked at for the first time

**Status:** decided on 2026-12-27 while building it (#307). Design 3.4, 15 and 17.2 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** the timeline for six pieces was written without a picture of it. What does it need once it can be seen, and how do
a film and a page of text share one window?

**Decision:**

- **All six pieces are in the picture from its first frame.** At 80% of the distance, seen from the left, the Pawn stood outside
  the window: he is the nearest piece on that side. The camera now stands at 95% and looks 1.5 units to the left, so that no
  piece is cut off from 1024 × 640 to 1920 × 1080. The story starts at the Pawn, so he may not be the one that is missing.
- **A sleeping piece looks asleep altogether.** Its seams are almost out, fainter than the King's when he
  sleeps, or nobody would see them light up; its gates are dark, and a channel comes with the piece it starts at. The
  light then runs from the Pawn to the Rook the way the text will, and only the King stays dark.
- **Nothing flickers.** The prototype let its seams flicker as they lit. Here each only grows brighter, so the limit of design 18
  holds without counting. The glow of the dark theme was the harder part: far away a seam is one pixel high, and during the
  flight its glow came and went from frame to frame. The glow now comes up when the camera is near.
- **The scene's clock leads.** It tells the page when the title goes and when the panel comes; the page draws the words, the
  bars and the fades. On a slow machine the film is slower, but its parts stay together.
- **The words wait for the picture here only, and not for long.** The title card is on screen while the scene loads, for 4 seconds
  at most. Then the reader gets the step in words, as on any other address. Before that, any key brings them at once. Building
  the scene holds the browser up, for about three seconds on a first visit (GTX 1650 SUPER) and one second later on, and
  nothing on the screen can move meanwhile. So the title comes in first and stands still while the scene is built, and at
  every other address the browser draws the words before it begins.

**Why:** the sequence shows the claim of the page in eight seconds, a model is one of six parts, and then hands over to the
part where the story starts. It may cost a reader neither time nor comfort, hence the way out by any key.

**Rejected:** the page timing the film itself (its clock runs on while the picture stalls, and stops at other moments in a hidden
tab); the panel readable during the film (two things to look at, and the letterbox would lie over it); remembering in the browser
that the film was seen (design 3.1 says once per page load, and the defence needs it to play again after a reload).

### 34.22 The lighter mode, and a picture that goes away

**Status:** decided on 2026-12-27 while building it (#308). Design 4.4 and 14 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** the page must run on a weak laptop and look the same there, only plainer. What happens when the page guesses the
quality wrong, and when the graphics card takes the picture away?

**Decision:**

- **The quality changes inside the running scene.** The step, the camera the reader turned and a movement under way all stay.
- **The adapter's name is read before the scene is made,** with a graphics context of its own that is given back at once. It asks
  for the strong adapter, as the scene does; on a laptop with two, it would otherwise read the name of the wrong one.
- **Full quality is judged only while the picture is drawn all the time.** A hidden tab, the opening sequence, reduced motion, a new window size and a
  change of quality all start the measurement anew.
- **The reader's press is final.** After it the page ignores what the scene measures, also in a window that was too small for a
  while and has the picture again.
- **Only the blur of the bloom is half size.** With all of it at half size, every second row of the picture was skipped when
  picking out what glows. A seam is one pixel high there, so it glowed in blotches. Picking out costs one small pass.
- **Solid panels have a colour of their own,** close to what the glass looks like. On pure white the white "Next" button of the
  light theme could not be seen.
- **A context that comes back is filled again in place.** three.js uploads almost everything by itself. The exception is the room
  that lights the pieces, which was drawn on the graphics card and is drawn again.
- **The message that the quality changed stays 6 s,** not the 2.6 s of other short messages. It is longer, and the switch
  itself holds the page up on exactly the machines that see it.

**Rejected:** a new scene for each quality (it would lose the camera and flash); letting the scene decide its own quality (the
pill must show it, and the reader's choice must win); keeping the choice for the next visit (design 14.1 ends it when the page is
left).

**Known limit:** the adapter's name is a guess. A strong Intel card starts in the lighter mode, and one press corrects it. Speed on
integrated graphics is still not measured on a real laptop; the owner's ticket for it is in design 20, number 18.

### 34.23 The final check: what only measuring found

**Status:** decided on 2026-12-27 while checking the finished page (#309). Design 4.2, 12.1, 14.2 and 18 of
[`how-it-works-page.md`](how-it-works-page.md) point here.

**Question:** every ticket had looked at its own pictures. What is still wrong with the page as a whole?

**How it was checked:** all 31 steps, the six opened pieces and the view of all six were pictured in the five windows of design
19.3 in both themes, on a local build in Edge, with a script that looks for boxes that overlap or leave the window. The contrast of every text was
measured against the pixels behind it, at rest and on the way through the tour. The owner then narrowed the check to the
deployed app in Chrome. There the tour was gone through again, the frames were timed on the owner's GTX 1650 SUPER, and the flashes
were counted.

**Decision:**

- **The panels over the picture are denser.** The app's glass was measured over still glows. Here a black piece passes behind it,
  and the contrast of the note fell to 2.8:1. At 93% in the light theme and 76% in the dark one, text holds 4.5:1 over the
  worst place found. The first choice, 82% and 60%, was enough for text straight on the panel, but not for the small coloured names
  of the roles inside a message, whose own glass lightens the dark panel further. A test computes both from the tokens.
- **The line of keys under the transport stands on glass too.** Straight on the picture, it had a contrast of 1:1 where a black
  piece reached the bottom of the window.
- **"Dimmed" has a limit.** The tokens of step 3.2 are the ones of 3.1, shown fainter because nobody reads them any more. At
  45% they had 3:1; at 65% they are still clearly fainter and can be read.
- **The canvas of a plate stays in main memory.** While its parts appear, a plate is drawn anew in every frame. From a canvas on the
  graphics card, that made 10 to 18% of the frames late in the 17 steps with a plate, and none in the others. With the
  other kind of canvas, tried in the deployed page, none of 275 frames was late.

**Why:** the first three were seen by nobody in seventeen tickets, because a reader who knows the words reads them anyway. Only a
number says that somebody else cannot.

**Rejected:** a dark or light shade under the whole bottom of the picture (it hides the foot of every piece); drawing a plate only in every second
frame (it halves the work and leaves each drawing as slow as it was); moving the pieces away from the panels (design 10.1 already
gives them all the room there is).

**Speed, in numbers:** the deployed page in Chrome on the owner's GTX 1650 SUPER, 1920 × 919, full quality, nothing else running, the canvas
changed as above. All 30 steps after the first ran at 60 frames per second, and none of about 7,200 frames was late. The JavaScript of a frame
took 1.2 to 1.6 ms at the median without a plate, and 7 to 9 ms while the parts of a plate appear, which is over the 6 ms of design 14.2.
At 60 frames per second a frame has 16.7 ms, so nobody sees it; #416 looks into it.

**Flashes, in numbers:** they were counted at 1920 × 919 in the dark theme on every frame of all 30 step changes and of the way to the view of
all six: at most 17 of the 160 tiles in a block of a third of the window flashed more than three times in a second, and WCAG 2.3.1 allows a quarter,
40.

**Known limits:** the canvas fix was timed by changing the option in the deployed page, not in a deployment of its own. Of what a screen
reader gets, only the names, the roles and the order were checked. Hearing the page is the owner's part, on the pull request of #309, and so
is a laptop with integrated graphics (#310).

## 35. How Claude Code builds a ticket

**Status:** decided on 2026-12-23 (#317), after an audit of the instructions Claude Code reads in this repository. The
rules themselves are in [`CLAUDE.md`](../../CLAUDE.md); this section says why they are what they are.

**Question:** KingsTurn is written with a coding agent, so the instructions it reads shape the code the way a style guide
and a review policy shape a team's. Three weeks of additions had left them contradicting each other. Who pushes and
merges? When do the checks run? How is the agent held to the coding standards, and not only judged by them afterwards?

**Decision:**

- **The coding standards load in every session.** `CLAUDE.md` imports `CODING_STANDARDS.md`. The author goes through its
  checklist before the review, and the Definition of Done, the pull request template and the subagent brief ask for it.
- **Both reviews, one round of fixes, one full check, then the push.** One review compares the change with the standards
  and the ticket, the other looks for bugs. The author judges each finding instead of obeying it.
- **Claude merges when every check is green.** A ticket that changes how a screen looks waits for the owner, who sees
  screenshots in both themes first. A change to secrets, sign-in, input handling or infrastructure gets a security
  review as well, which Claude runs itself, because the owner no longer reads every pull request before the merge.
- **A ticket stays inside its issue.** Other work that is noticed is listed in the final answer, not done.
- **A subagent builds, the session that leads it reviews and merges.** The subagent commits and reports, gets the findings
  that hold up, and only then runs the full check and opens the pull request: the same order as for a single session. It
  reports each test it saw fail in one line, not with the whole output.
- **Effort follows the work:** high for grilling, specs and the weekly architecture review, medium for building a ticket.
  Opus 5.6 gets the same context window of one million tokens as the other models.
- **A changed screen is looked at before the owner sees it:** by the author, and for a new screen also by a fresh agent
  with the reference picture. Two rounds at most.
- **One set of process skills.** The superpowers and design plugins are off, because the Matt Pocock skills and
  `kingsturn-ui` do the same jobs.

**Why:**

- In #292 and #293 the standards were not opened before the review, and in #293 the review then found an unsafe cast
  (TS-3) and four pieces of unused code (GEN-6). A sentence that asks the agent to read a file works only if the agent
  decides to open it. An import does not depend on that, and it is loaded again when a long session is compacted. It
  costs about 7,300 tokens per session.
- The full check takes about 8 minutes. Before the review it is out of date as soon as the review's fixes go in: #293
  ran it twice, and #292 pushed those fixes without running it again.
- The two reviews found different faults in #293. The first found the cast, the unused code and focus that got lost at
  the first and last step. The second found four more, among them an address that showed an empty page, and reported
  one fault that was not there.
- The rule that Claude merges on green was already written down, but `/implement` ends at a commit and the workflow guide
  said the owner approves every push. Finished work waited 58 minutes in #293 and almost six hours in #292. A merge does
  not deploy by itself: the `production` environment needs the owner's approval.
- No automated check can say whether a picture looks right, so that decision stays with the owner.
- Pasting whole test failures had stopped being useful: 2 of the last 40 merged pull requests did it, one of them with
  almost 44,000 characters. The proof that a test failed first fits in a line.
- The effort levels of two models do not compare, so the guide advises starting at medium again. The large window is for
  grilling: the longest one reached 586,000 tokens, and the spec is written from that conversation. The price is that
  long sessions cost more.

**Rejected:** a sentence in `CLAUDE.md` that points at the standards (see above); a rule scoped to `backend/` and
`frontend/` paths (it loads when a matching file is opened, so a plan is made without it, and a change made by a shell
command does not load it); keeping only one review (each missed what the other found); merging tickets that change a
screen without the owner; renaming `CONTEXT.md` to the `GLOSSARY.md` the skills look for (more than 40 files name it, and
one line says they are the same).

**What to watch:** the times come from two tickets, both built on Opus 5.5. If loading the standards works, the standards
review should have less to report. In #293 it found three MUST rules broken, in six places. Each ticket's journal entry
now notes its number, so the next ones can be compared with that.

**Changed on 2026-12-26 (#388),** after an audit of 14 ticket sessions on the owner's second machine:

- **Frontend work starts with the `kingsturn-ui` skill** (rule 13). All 14 sessions changed the frontend, and 7 never loaded it.
  Rejected: importing it into `CLAUDE.md` like the standards, because every backend session would pay for it too. The rule is
  a sentence, with the weakness described above, so the next frontend tickets have to show whether it is followed.
- **The warning about edits by inline script is gone.** It fired 59 times in 11 of the 14 sessions, no damaged file was found, and
  the edits went on. The advice stays in `CLAUDE.md`, and CI still fails on NUL bytes.
- **Three more plugins are off:** vercel, csharp-lsp and jdtls-lsp, which no session used.

## 36. Coding standards that an agent can follow and a tool can check

**Status:** decided on 2026-12-23 (#321). The rules are in [`CODING_STANDARDS.md`](../../CODING_STANDARDS.md); this section
says why they changed.

**Question:** since §35 the standards load in every session, so each line costs context every time, and a rule that only a
reader can check is checked only when somebody looks. Which rules earn their place, and what makes code easy to change for
an agent that sees a few files at a time?

**Decision:**

- **A rule that a tool can check goes to the tool,** and the text says `[tool]`. ESLint now refuses a forgotten case of a
  union, a default export, a `fetch` outside the API client, raw HTML and debug output. Ruff now refuses naive datetimes,
  commented-out code, private access, an f-string as a log message and a `TODO` without an issue. Today's code obeyed all
  of them. Rules that older code still breaks are switched on in the review of the whole codebase.
- **Six new rules, each about finding or reading code with little context:** names that a text search finds (GEN-13), one
  way to do each thing, with a table that names it (GEN-14), Python types that say what is allowed (PY-16), a boolean that
  is named at the call (PY-17), errors that say what to do next (ERR-6), and expected values that are not computed by the
  code under test (TEST-8).
- **Rules became checkable.** GEN-8 says which numbers need no name, GEN-11 gives a size for tests and for components,
  PY-7 says where a broad `except` may stand, and R-3 says what an effect is for instead of what it is not for.
- **Two rules retired:** TS-8 is part of TS-3, and SEC-4 covered tokens in the browser, which KingsTurn does not have.

**Why:** in the eight standards reviews saved on the owner's second machine, the hard findings were mostly the same three:
an unsafe cast (TS-3) and an unnamed value (GEN-8) in four reviews each, unused code (GEN-6) in three. All three can be
found by a tool, at least in part. ARCH-2 asked for folders by feature everywhere, although the backend is organised by
layer on purpose (ADR-0002), so a MUST was broken by design.

**Rejected:** a lint limit on the length of files and functions (about 35 components and functions are over 60
lines, so the limit would teach people to write disables); a docstring on every public function (54 would get one that
repeats the name); forbidding unnamed numbers in the frontend by lint (about 260 places, four fifths of them shapes and light in
the How it works scene).

**What to watch:** the number of MUST rules the standards review finds per ticket (§35).

## 37. What a screen says while it has no answer, or only an old one

**Status:** built on 2026-12-26 (#381). The review of the whole codebase (#322) had left eleven points open, because each
fix changes a screen.

**Question:** what does a screen show while data loads, when there is none, and when a read fails, now or after an earlier
one succeeded?

**Decision:**

- **The last answer stays.** When a later read fails, the queue's status, Compare and the Cost tile keep what they
  had, as the Game viewer already did, also when another Game has finished and the results are asked for anew. An
  error takes its place only when nothing was ever read. The Cost tile's last read, after an Experiment has ended, is
  repeated every 10 seconds until it succeeds: nothing else would repeat it, and a cost without the last Turns would
  look final.
- **One sentence of ours for a lost connection:** "The connection to the API failed." The browser's own words differ per
  browser. The API client makes it, so every screen says the same; the browser's error stays as its cause.
- **Seven load errors use `LoadError`,** and the queue's popover does too. Those that offer something better than
  reloading keep their own: "Try again" on Home and in the verdict, and the Tools pane, which says which Tools the setup
  keeps. A tile of the overview says it in one muted line, as it has no room.
- **A Tool's real name is a `Term` in the opened heatmap only.** In the overview's tile the whole tile is one link, and
  three more stops for the keyboard would stand in its way.
- **The estimate waits for a complete form.** It is not asked for while a Model, an AI setup or the Opening suite is missing,
  since the API would only refuse it.

**Rejected:** a note such as "this may be out of date" beside kept data. A failed poll is usually followed by a good one
seconds later, so the note would flicker. A stop or a resume of the queue that fails is still said at once.

**Known limit:** `LoadError` always ends with "Check that the API is running, then reload the page", also when the API did
answer, for example that there is no such Game.

## 38. KingsTurn writes everything a Model reads about a wrong tool call

**Status:** decided and built on 2026-12-26 (#390). The owner left the choice between the three options to Claude.

**Question:** when a Model calls a Tool with arguments that don't fit, the MCP Python SDK wrote the reason. Version 2.4 no
longer shows what the Model sent. A Model can use that to correct itself, so Games before and after the update would not be
played under the same conditions. When does KingsTurn take the update?

**Decision:** at once, because KingsTurn writes the text itself now. The MCP server still decides whether a call is refused.
KingsTurn then says why, from the schema the Model was offered and the arguments it sent. The exact text is in
[`experiments.md`](experiments.md), *Refused arguments*.

**Why:**

- **What a Model reads is part of the experiment.** Every other text of a Tool is KingsTurn's own and pinned by a test. This
  one belonged to two libraries: Pydantic wrote the reason, with its own version number in a link.
- **It costs nothing now.** The text changes once, and the thesis cites no Experiment yet. Later, the same change would
  separate the Games before it from those after.
- **The new text is better for the Model:** two short sentences in place of four lines with the name of an internal class and a
  link that no Agent can open. It keeps what 2.4 dropped, which is what the Model sent.

**No version changes.** The Tool set version covers what a Tool returns, and here no Tool ran. The `text` protocol's version
covers its block and its parser, and neither changed. The date in `experiments.md` separates old Games from new ones.

**Rejected:**

- *Staying on 2.3* while Experiments are compared. Security fixes for 2.3 may stop, and an update of Pydantic could still
  change the text.
- *Upgrading between two series of Experiments.* The same question would return with every later version.
- *Checking the arguments before the server sees them.* Two checks could disagree about which calls count as Malformed.

**Consequence:** if the server refuses arguments that fit, KingsTurn has no reason to give. Then the fault is its own, so the
Game is aborted (ADR-0016) and the Agent gets no Strike. A test sends every kind of wrong value to every argument of every
Tool and checks that each refusal is explained.

**Not covered:** the standalone MCP server (`python -m kingsturn.adapters.mcp`) answers an external client in the SDK's
words. No Game is played through it.
