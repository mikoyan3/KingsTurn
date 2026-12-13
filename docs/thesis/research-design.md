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
  result (ADR-0016, amended in #54).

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
