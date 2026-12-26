# Product and UI design

The general design of the KingsTurn application (not its exact look, which is decided while building),
with the reasoning behind each decision. This is the source for the thesis chapter on the system.
The research methodology is in [`research-design.md`](research-design.md).

## 1. Users and access

**Question:** Who uses the app, and who is allowed in?

**Decision:**

- There is one researcher and no roles.
- The UI is desktop-first (laptop width and up).
- The whole app sits behind Container Apps built-in sign-in with Microsoft Entra ID. Only the
  researcher and invited accounts (e.g. the thesis mentor) are allowed in.

See [ADR-0013](../adr/0013-entra-built-in-sign-in-single-researcher.md).

**Why:** The web app has public ingress. Without sign-in, anyone who finds the URL could start Games and
spend the Azure credit. Built-in sign-in needs no login code and nothing extra to secure.

**Rejected:**

- Our own login: more code and more attack surface.
- A public read-only area from day one: two permission levels before anyone needs them. It can be added
  later for the thesis committee.

## 2. Screens

**Question:** What are the main screens?

**Decision:**

| Screen | Purpose |
| --- | --- |
| **Experiments** (home) | List of Experiments: name, Agents, Game count, spend against Spending cap, status. Create a new Experiment. |
| **Experiment detail** | The main working screen. Tabs: Agents, Games (list; play N Game pairs), Results (leaderboard, move-quality and tool-use charts), Cost. Replaced by tiles in §11.7. |
| **Game viewer** | Move-by-move replay with the Turn trace of each move. |
| **Harnesses** | Harness versions: view, create a new version from an existing one, compare two versions. |
| **Models** | The lineup: deployment, Tool-call protocol, check result, current Price table entry. |
| **Spending** | Global spend against the global cap, by Experiment and by Model. |
| **Compare** | Comparison across Experiments. Present in navigation from the start as a placeholder ("To come..."); built when two Experiments are worth comparing. |

**Why:**

- **The screens mirror the domain model.** Each screen shows one concept from `CONTEXT.md`.
- **Results live inside Experiment detail.** Every result is computed per Experiment (§2 of the research
  design).
- **Early cross-harness comparison doesn't need Compare.** It is covered by a single Experiment
  containing both Harness versions.
- **Compare is visible from day one.** The placeholder shows the planned shape of the app without
  building it early.

## 3. Watching Games and the Game queue

**Question:** Are Games watched live or only replayed, and how do queued Games run?

**Decision:**

- **Live viewing by polling.** The Game viewer re-fetches an in-progress Game every 2–3 seconds. One
  viewer component serves both live viewing and replay.
- While a Turn is in progress, a "thinking…" indicator shows the tool calls made so far. Built in #123:
  the Turn in progress is stored as a snapshot after every model call and tool call, so the poll reads it
  like any other data, even once the worker runs in another process (ADR-0024).
- **One Game at a time, globally, in order.** A status line shows the running Game, the number queued
  and the spend so far.
- A **"Stop after current Game"** control.
- Streaming and parallel Games are postponed until they are needed.

**Why:**

- **Games are slow.** A Game with a 20K-tokens/min Model can take tens of minutes, so replay-only would
  leave the researcher staring at "running…".
- **Polling keeps one data path.** Every Turn is already written to the database, so polling reads the
  same data the replay uses. Streaming would add a second path and fits badly with scale-to-zero
  containers.
- **Sequential running suits the constraints:**
  - it respects small quotas;
  - it makes the Spending cap check before each Game exact;
  - it keeps rate-limit throttling from distorting latency measurements.

**Rejected:** streaming (server-sent events or WebSockets) for now; replay only; parallel Games for now.

## 4. The Game viewer

**Question:** What does the Game viewer show?

**Decision:** three areas.

- **Board:**
  - the position at the selected move, with the last move highlighted;
  - Illegal move attempts drawn as red "ghost" arrows;
  - an optional Referee best-move arrow, off by default;
  - arrow keys step through the Game.
- **Moves and evaluation:**
  - the move list, with each move's class shown by colour and symbol (Great `!!`, Best `★`, Good plain,
    Inaccuracy `?!`, Mistake `?`, Blunder `??`);
  - a clickable Winning-chances graph across the Game;
  - a Game summary: result, how the Game ended (including Forfeit reason), and per-Agent totals
    (Accuracy, move classes, Illegal and Malformed counts, tokens, cost).
- **Turn trace** for the selected move:
  - what the Agent saw (Turn message and incoming Note);
  - a step-by-step timeline of model calls and tool calls with their results, each expandable to the
    raw request and response;
  - Turn statistics (tokens incl. reasoning, latency, cost, model calls and Strikes used against the
    Turn budget, outgoing Note).

**Why:**

- **The Turn trace is the centrepiece.** The thesis argues that *how* an Agent reached a move matters as
  much as the move, and the trace is where that becomes visible.
- **Ghost arrows make errors concrete.** They show the kind of error, e.g. a piece sliding through
  another.
- **The engine arrow is off by default.** The researcher should not read the Game through the engine's
  eyes.

## 5. Results views

**Question:** Which results does an Experiment's Results tab show?

**Decision:** eight views. All rates are normalised per 100 moves or per 100 Turns.

| # | View | Answers |
| --- | --- | --- |
| 1 | Leaderboard: W/D/L, score, Rating ± uncertainty, Accuracy, average centipawn loss, Blunders/100 moves, Illegal attempts and Malformed calls/100 Turns, Forfeits, tool calls per Turn, cost per move, latency per Turn | overview |
| 2 | Head-to-head matrix | who beats whom |
| 3 | Move-class distribution per Agent (100% stacked bar) | RQ1, quality of play |
| 4 | Accuracy by game phase | where play breaks down |
| 5 | Tool-use heatmap (Agent × Tool, calls per Turn) | RQ1/RQ2, tool use |
| 6 | Most common tool sequences per Agent | tool-use strategy |
| 7 | Quality vs cost scatter (Accuracy against $ per move) | the Tier argument (research design §4) |
| 8 | Illegal attempts by move number | losing track of the board over a Game |

The leaderboard (1) and the move-class distribution (3) are built first (#31); views 4–8 follow in
#32, with the definitions in research design §19. The tool-use heatmap (5) and the tool sequences
(6) are tables; every chart downloads as SVG and PNG in the light theme.

**Why:**

- **Each view maps to a research question.** None is there for decoration.
- **Normalised rates are fair.** Games differ in length, so raw counts would favour Agents that lose
  quickly.
- **The quality-vs-cost scatter carries the Tier argument.** It makes visible the cost differences that
  the Tier definition openly admits.

## 6. Component stack

**Question:** Which component library, chessboard and chart library does the UI use?

**Decision:**

- **shadcn/ui + Tailwind CSS** for components.
- **TanStack Table** for tables and **TanStack Query** for server state.
- **Recharts** through shadcn's charts for charts.
- **react-chessboard** for the board.
- The project skill `.claude/skills/kingsturn-ui/SKILL.md` holds the conventions for agents.
- The shadcn MCP server is registered when shadcn is first installed.

See [ADR-0014](../adr/0014-frontend-component-stack.md).

**Why:**

- **Owned component code suits a long project.** shadcn generates the code into our repository, so the
  components can be read, changed and explained.
- **It is well understood by AI agents**, and its charts and tables cover every planned view.
- **react-chessboard is permissively licensed** and supports the arrows the Game viewer needs.
- **The project skill keeps the UI consistent.** Many agent sessions will build the UI, so the
  conventions live in one place they all read.

**Rejected:** Mantine, MUI, Ant Design; chessground (GPL-3.0); ECharts and Nivo.

## 7. Creating Harness versions

**Question:** How does the researcher create and change Harness versions?

**Decision:**

- **A structured form.** Fields:
  - name;
  - system prompt;
  - Turn message template, with placeholders `{fen}`, `{side_to_move}`, `{move_number}`,
    `{opponent_last_move}` (as built in #28: the Note, if any, always follows the rendered template,
    and the Tools are not a placeholder: `native` sends them as function definitions, `text` describes
    them after the system prompt);
  - Tool-call protocol;
  - Tools (since #220 one switch each, §11.12; a Tool set before);
  - temperature;
  - reasoning effort;
  - the Turn budget fields.
- **"New version from this"** pre-fills the form. Saving creates the next version and never changes the
  old one.
- **Every new version requires a "what changed and why" note.**
- **Preview:** shows the exact system prompt and Turn message a Model would receive for a sample
  position (after 1. e4 e5 2. Nf3), under the draft's protocol; switching the protocol and previewing
  again shows the other (#28). A version with `write_note` shows a sample Note.
- **Compare:** a side-by-side diff of two versions (text diff for prompts and templates, a table for
  settings).
- **Export:** a version can be exported as JSON.
- **No per-model fields.** Every Model in an Experiment receives byte-identical prompts.

**Why:**

- **Changes are versions, not edits.** Immutable Harness versions (ADR-0006) mean a change always
  creates a new version.
- **The note records the reasoning.** The required note captures why each harness change was made, at
  the moment it is made. It feeds `experiments.md` and the thesis.
- **Preview removes guesswork.** It shows exactly what a Model sees.
- **Identical prompts by construction.** Leaving out per-model fields guarantees every Model gets the
  same prompts, a fairness requirement.
- **Export supports reproducibility.** A JSON export can go in a reproducibility appendix.

**Rejected:**

- Raw JSON editing: error-prone and hard to review.
- Per-model prompt variants: they break the comparison within an Experiment.

**Follow-up decisions (2026-12-07, after #28 was built):**

- **Agents are made when an Experiment is created (#30), not on the Harnesses screen.** The researcher
  picks Model × Harness version pairs; the API reuses the Agent for a pair or creates it, named
  `<model> · <harness version name>`. Why: an Agent only matters once it plays, and an Experiment is
  where it plays. One Agent per pair keeps its Games together across Experiments, while Ratings stay
  per Experiment. Rejected: a separate Agents screen (one more step between a new version and its first
  Game, for no extra information); a new Agent per Experiment (duplicate Agents with identical
  configuration).
- **The Tool sets come from the API (#143).** The form lists what the Tool server actually serves, with
  each set's Tools. Why: a list copied into the frontend drifts the first time a layer is added, and
  the Models screen already follows the same rule (no hard-coded lineup, #29). Rejected: keeping the
  copy with a test that compares it to the backend (catches drift late, still two places to edit).

## 8. Exports for analysis and the thesis

**Question:** What can be exported?

**Decision:**

- **An Export bundle per Experiment** (one zip):

  | File | Content |
  | --- | --- |
  | `experiment.json` | Full Harness versions, Agents, Opening suite, Referee settings, Price table version, metric definitions version |
  | `games.pgn` | Every Game, annotated with Evaluations and move classes |
  | `moves.csv` | One row per Move |
  | `turns.csv` | One row per Turn |
  | `tool_calls.csv` | One row per Tool call |
  | `model_calls.jsonl` | Raw request and response of every model call |

- Every chart can be downloaded as SVG and PNG.
- A single Game can be downloaded as PGN.
- An `analysis/` folder in the repository holds notebooks that read Export bundles and regenerate the
  thesis figures.

**Why:**

- **Every thesis figure is traceable.** Each figure leads back to one notebook and one bundle.
- **`experiment.json` makes reproduction possible.** It carries everything needed to set the Experiment
  up again.
- **PGN fits existing tools.** It opens in any chess program or on Lichess.
- **CSV opens everywhere.** The data is small, so Parquet's speed is not needed.
- **Exporting early checks the data.** A full bundle for an early Experiment is the first place errors
  in the data would show.

**Rejected:**

- Parquet: unnecessary at this size.
- Notebooks reading the production database directly: harder to reproduce and couples analysis to the
  schema.

## 9. Language, theme and accessibility

**Question:** What language is the UI in, how does it look in broad strokes, and which accessibility and
format rules apply?

**Decision:**

- **The UI is in English.** The thesis is written in **Serbian**, so a Serbian term mapping is added to
  `CONTEXT.md` as an appendix when the thesis writing starts.
- **Two themes**, following the system setting:
  - **Light:** an off-white background, black text and a royal-blue accent.
  - **Dark:** not pure black. A deep purple-blue (indigo) background with soft blue and orange radial
    glows, white text and a warm orange accent.
- **Buttons are glass:**
  - a translucent surface;
  - a background blur;
  - a thin light border;
  - a faint accent tint on primary buttons.
- **Exported charts and figures always use the light theme.**
- **Accessibility:** WCAG 2.1 AA contrast, including text on glass surfaces; full keyboard navigation;
  move classes never shown by colour alone.
- **Formats:**
  - dates are shown in the UI as **DD-MM-YYYY** (the researcher's choice);
  - stored data, the API, Export bundles and repository docs keep ISO 8601 (YYYY-MM-DD), which sorts
    correctly and parses reliably in analysis tools;
  - USD with 4 decimals per Turn and 2 per Game;
  - grouped large numbers.

**Why:**

- **English avoids translating every term.** Domain terms, code, prompts and the literature are all in
  English.
- **The look is the researcher's choice.** The researcher chose it from a reference design: a dark
  navy-indigo page with blue and orange glows.
- **Light exports keep figures consistent.** Thesis figures look the same whichever theme was in use.
- **Glass needs an explicit contrast rule.** Translucent surfaces take on the colour behind them, so
  contrast has to be checked on the actual backgrounds.

**Rejected:** a Serbian or bilingual UI; a pure black dark theme; solid-fill buttons.

## 10. Build order

**Question:** What is built first?

**Decision:**

- **Step 0: model-access check.**
  - Deploy the remaining Models.
  - For each Model, one native tool call where supported, and 20 fixed positions on the `text`
    protocol, recording the malformed-call rate.
  - Record the results in `experiments.md`.
  - Confirm that one Foundry adapter serves all Models.
- **Slice 1: the thinnest path through the whole system.**
  - gpt-4.1-mini vs gpt-4.1-mini, `native` protocol, Tool set `bare`, standard starting position.
  - Started from an API call, with one seeded Experiment and one seeded Harness version.
  - The Agent loop with Turn budget and Forfeit, and the full Turn trace stored in Postgres.
  - A basic polling Game viewer: board, move list, Turn trace with raw requests and responses.
  - A fake model for tests.
  - Runs locally in Docker Compose.
- **Later slices, in rough order:**
  1. Referee and move classes
  2. Observe and Calculate tools over MCP
  3. `text` protocol
  4. Opening suite and Game pairs
  5. Experiment and Harness screens
  6. Leaderboard and Ratings
  7. Export bundle
  8. Entra sign-in and the Azure Job runner
  9. Spending caps and the spending screen

**Why:**

- **Step 0 settles the riskiest assumptions first.** It checks which Models can take part, and whether
  one adapter fits them all, for about $1, before code depends on the answers.
- **Slice 1 proves the hardest new piece.** That piece is the Agent loop with its complete trace, built
  end to end at the lowest cost (about $0.70 per self-play Game).
- **Running locally avoids Azure cost and deployment work** while the core is still changing.
- **Stockfish is not needed in Slice 1.** Games are Agent vs Agent, so the Referee can come next.

## 11. Redesign after the first real use

**Status:** agreed with the owner on 2026-12-10 in two interview rounds and a choice between three prototypes;
built ticket by ticket (spec #207; §11.1 onwards say what is built). Where it differs from §2–§9, this section wins.

**Prototype:** [`prototypes/2026-12-ui-redesign.html`](prototypes/2026-12-ui-redesign.html), "Final mix". It is
throwaway code with invented data: it shows the look, and the text below decides.

**Question:** The owner used the app and found it generic, hard to follow and lifeless. What changes?

**Decision:**

- **Reader:** someone with basic chess and basic AI knowledge. Plain words come first; raw data sits behind
  "Technical details".
- **Mood:** glass panels over strong blue and orange glows, a match scoreboard with plain-language
  commentary, and a compact step-by-step list of how the Agent decided. The palette of §9 stays.
- **Composition:** airy glass panels (prototype A) are the base. The Game and Experiment screens add a full-width
  scoreboard on top (B). Under the board is a strip with one column per Turn and one block per step (C). After
  the Game the verdict takes the strip's place, and a button switches between the two.
- **Scoreboard with three or more Agents:** the Experiment screen shows a ranked scoreboard instead, one coloured
  row per Agent, ranked by Rating; choosing two rows opens their head-to-head. With two Agents it stays two-sided. The prototype
  shows only the two-sided one.
- **Navigation:** a slim full-width glass bar on top, with the app's name in the left corner.
- **Game viewer:** the Agents face each other, one on each side of the board, each with its own thinking and
  Tools. The page does not scroll; Moves and Referee details open in a drawer or tabs.
- **A Move on the board:** a ghost stays briefly on the square it left, a solid line with an arrowhead leads to
  the new square, and that square pulses. The arrow stops at the square's edge, so it never covers the piece.
- **Pace:** the viewer plays Turns one at a time, as thinking, Tools, Move. A Turn takes at least
  2 seconds at normal speed. The viewer has pause, 1×/2×/4× and "Jump to live", and always shows the real
  thinking time.
- **Referee:** still judges after the Game (ADR-0023). The viewer shows a clear "reviewing" state, then a
  labelled verdict: who played better, each side's Accuracy, and the turning point.
- **Verdict rules:** the side with the higher Accuracy "played better"; a gap under 2 points is "evenly matched". The
  turning point is the Move that lost its own side the most Winning chances. If that loss is below 0.10 (the
  Inaccuracy threshold), the Game had no single turning point. The "reviewing" state shows no progress count,
  because the API has none.
- **Compare** is built (research design §26).
- **Theme:** opens dark, with a visible light / dark / system switch. Replaces "following the system setting".
- **Words on screen:** a Harness version is called an "AI setup", and an Agent is shown as its Model and setup.
  Code, API and thesis keep the terms of `CONTEXT.md`.
- **How an Agent decided:** its Explanation or Reasoning, then its steps, each with what the Tool answered.
- **Look:** clear glass buttons (a soft pill with one thin edge); Bricolage Grotesque for headings, Hanken
  Grotesk for text, Barlow Condensed only on scoreboards.
- **Colour:** each Model keeps one colour everywhere. When two Agents share a Model, the second has a lighter tint
  of it, as on the prototype's Compare screen, and both show their setup's name. A word or icon,
  not the colour, shows who plays White.
- **Home:** a new first screen with the running Game, or else the latest result, above the Experiments.
- **Games:** each Game pair is shown as one small match, with final positions and advantage lines; a switch
  changes to one slim row per Game.
- **Experiment detail:** an overview of tiles that open to full size, instead of one long Results page: who is
  ahead, Games, play quality, tool use, cost.
- **Leaderboard:** the full table stays, with Ratings, their intervals and the "provisional" mark. It is inside the
  opened "who is ahead" tile.
- **Graphs:** head to head (overview, Compare); move classes, Accuracy of every Game, and Illegal move attempts
  by move number (play quality); the story of a Game (Game viewer); Tool heatmap (tool use). Each has a
  one-sentence takeaway. Below 5 Games, numbers replace the Accuracy dots. The quality-vs-cost scatter and Accuracy by Game
  phase leave the screen; their data stays in the API and the Export bundle.
- **Harness form:** every Tool has a switch, with the old Tool sets as presets; `submit_move` is always on. The
  form warns, but does not block, when a version changes more than one thing (research design §25).
- **Motion:** expressive: panels glide, numbers count, bars grow. Reduced when the system asks for it.

**Why:**

- **Colour follows the Model**, because Agents swap sides within a Game pair. Side colours would show the same
  Model blue in one Game and orange in the next.
- **Pacing belongs to the viewer.** Games poll every 2.5 s while a model call took about 0.7 s, so several
  Moves arrived together and slid at once. Slowing the Agents instead would distort the latency data.
- **The real time stays visible**, so a slowed replay cannot be mistaken for a slow Model.
- **The better player can lose.** An Agent can play more accurately and still lose by a Forfeit, so the verdict
  names the better play and the result separately.
- **The Referee looked missing** because its review took over two minutes in Azure behind one grey line.

**Rejected:** a board in perspective (harder to read); a sidebar; live judging after each Move (backend work
and more compute); delaying the Agents themselves; icon-only navigation; tabs on Experiment detail; "lit edge"
and "liquid" glass buttons; a dotted trail for a Move; prototypes A, B or C on their own; a
showpiece animation at the end of a Game.

### 11.1 The look and the top bar, as built (#208)

**Decision:**

- **Theme switch:** three buttons (light, dark, system) at the right end of the bar. The choice is stored in
  the browser and applied by a small script before the first paint. Dark on a first visit.
- **Game queue in the bar:** the state in a word or two ("Running · 3 queued", "Held · 2 queued", "Stopping"),
  opening to the full status with the reason the queue is held and Stop / Resume. A held queue gets a warning
  edge and icon in the bar, so it is seen without opening it; it does not borrow the "current page" look.
- **API status:** moves from the header to the foot of the page.
- **Narrow window:** below laptop width the page names hide visually (they stay the links' names for screen
  readers) and the bar scrolls sideways, as in the prototype. Since "How it works" made seven links (#293), "laptop
  width" for the bar is 1280 px (research design §34.7).
- **Model colours:** dark gpt-4.1-mini `#5f82f5`, Llama `#e8691b`, gpt-oss `#00a888`, as in the prototype;
  light `#3a5fdc`, `#c4540f`, `#00866c`. Each has a lighter tint. All six pass the colour-blindness check of
  the `dataviz` validator in both themes. In the light theme the tints are below 3:1, so a tint always comes
  with the Agent's name.
- **Muted text in dark** is the prototype's soft colour `#c3c8e6`. The older `#b6bbdb` reached only 4.4:1 on
  glass over the orange glow.
- **The light theme changes (the owner's choice on 2026-12-11, replacing §9's royal-blue accent):**
  - glows as bold as in the dark theme;
  - primary buttons, the current page and the selected option are white pills;
  - secondary buttons are glass tinted with the dark theme's orange;
  - the marks that used blue (focus ring, switches, links) use a darker orange `#b9400c`, which reaches 3:1
    over the bold blue glow;
  - muted text is `#4a4d5e`, because `#55586a` reached only 4.1:1 over the bold blue glow.
  The dark theme keeps its orange-tinted primary and plain glass secondary buttons.

**Why:**

- **The full queue status does not fit in a slim bar.** In a narrow window it would push the pages out. A
  word in the bar keeps it visible; the menu keeps every control one click away.
- **The narrow window is the exception.** The app is desktop-first (§6), so the rejected "icon-only
  navigation" holds at laptop width and up, where the names are always shown.
- **The light theme follows the owner's taste.** After seeing both themes built, the owner found the faint
  light glows timid and the blue accent foreign to the look. A white primary and an orange secondary match
  the dark theme's warmth.

**Rejected:** a second row under the bar for the queue (the bar would no longer be slim); following the
system theme by default (§11 says the app opens dark).

### 11.2 Paced playback, as built (#209)

**Decision:**

- **Phase lengths at 1×**, from the prototype: thinking 0.85 s, a step 0.45 s (an Illegal move attempt
  1.2 s, so its red arrow can be read), the reason 1.2 s, the Move 1.5 s. The shortest Turn, without a tool
  call, is 2.35 s. 2× and 4× divide every phase.
- **The board while a Turn is played** shows the position before it, with the previous Move's arrow. Only
  the current step's Illegal move attempt is drawn. The Move then slides, and its arrow stays while the Turn
  is shown.
- **Only the Move being played slides.** A position reached by stepping, choosing a Turn or "Jump to live"
  appears at once. Otherwise a jump of several Turns would slide several pieces together.
- **"Behind"** counts the stored Turns not yet shown complete. It and "Live" are shown only while the Game
  can change. For a finished Game the jump button says "Jump to the end".
- **The move list keeps every stored Turn**, so any of them can be chosen. The Turn in focus is marked,
  also while it is being played.
- **Play at the end of a finished Game** starts again from the start position.
- **Real thinking time** is the sum of the Turn's model call latencies. It is shown while the Turn plays
  and in its closing sentence ("… played e4 after thinking for 2.0 s.").
- **The second Agent of the same Model** is the one with the larger id. Its arrow takes the tint, and the
  tint stays with it when the Agents swap sides.
- **A Turn watched live is replayed once stored.** Caught up, the viewer shows the Turn in progress
  from `turn_in_progress`; when that Turn is stored, it plays through its phases like any other. Its
  steps are seen twice, but every stored Turn is shown the same way.
- **Animations follow the speed:** the slide, arrow, pulse and ghost run 2× or 4× faster, so they fit the
  shorter `move` phase.
- **Screen readers** hear the chosen Move only while paused, and the step list is not announced, so
  autoplay does not flood them.
- **The `reason` phase** is reached by a Turn whose Model said something (#210, §11.3).

**Why:**

- **Phase times follow the prototype,** which the owner chose; they keep the slowest Turn readable and
  the fastest above the 2-second floor.
- **A jump appears at once,** because sliding is how the viewer shows one Move. Several pieces sliding
  together was the problem this ticket fixes.

**Rejected:** hiding Turns the playback has not reached from the move list (choosing a later Turn is a
feature); a "behind" count for a finished Game (there is no real Game to be behind).

### 11.3 The Model's words and its steps, as built (#210)

**Decision:**

- **Under each Turn's closing sentence,** a panel "How … decided" shows the Model's words first, then its
  steps. Words are labelled "Reasoning" (returned by a reasoning Model by itself), "Explanation" (the reply
  text of an Agent whose Harness version asks for one, #222) or "Message" (other reply text), each joined
  over the Turn's model calls. A part with nothing in it is left out, so a Turn without
  words shows only its steps.
- **Each step is one plain sentence with what the Tool answered:** "Tested Nd5: the opponent has 27
  replies", "Looked at e4 (White pawn): attacked by 2, defended by 0", "Played e4". An Illegal move attempt
  gives its reason in words, retold for the reader ("Tried Nf6, but its knight on g8 cannot move to f6.";
  the Tool told the Model "your knight"), and is marked with an alert icon; a Malformed tool call says it was broken and why. A Tool the viewer does not know is shown by
  its real name with the first line of its answer.
- **While a Turn is played,** the steps appear one by one under "… is thinking…", and the words appear above
  them in the `reason` phase, before the Move. The Turn in progress of a live Game shows its steps; its words
  come once the Turn is stored.
- **"Technical details"** opens the Turn statistics and the Turn trace (Turn message, Notes, raw requests and
  responses, tokens, latency, cost). It is closed at first and stays open while stepping through Turns.

**Why:** the reader first wants the point, then how the Agent got there; the raw record stays one click away
for checking.

**Rejected:** showing the raw response text as the Model's words (it is JSON); hiding the steps when there
are words (the steps are what the Agent did).

### 11.4 Agents face to face under a scoreboard, as built (#212)

**Decision:**

- **Scoreboard:** White's Agent is on the left and Black's on the right, as in the panels below. Each side
  gives the Model, "Plays White" or "Plays Black", and the setup's name. The colour is a thick edge and a
  tint that fades out, with the text in the foreground colour. The middle shows the match score and one line
  on how the Game stands: waiting, in progress, its result and how it ended, or aborted.
- **Match score:** the head-to-head of the two Agents in this Experiment, a draw as ½ each. It is read when
  the Game opens and again when it ends, and is not polled. When one Agent plays both sides there is no
  score, and the scoreboard says so.
- **Agent panels:** each shows the Turn its Agent is thinking about, or else its last Turn shown on the board.
  So both sides' latest decisions are in view together. The layout sets the panel's size; a long Turn
  scrolls inside it. The thinking side has a glowing edge in its Model's colour and says "is thinking…".
- **Strip:** White's Turns in the upper row and Black's in the lower, one column per move number. A block is
  a tool call; an Illegal move attempt is a hollow red block. Turns the playback has not reached are paler.
  The strip is one Tab stop, and ← / → take the focus along. A very long Game scrolls inside the strip.
- **Drawer "Moves and details":** the move list, the Referee's best-move switch, the Evaluation set choice,
  the Winning-chances graph (moved to the verdict in §11.5), the Game summary, the technical details of the Turn on the board, and the PGN
  download. It is not modal: the board and the playback stay in use beside it. The summary table has one
  column per Agent, so that it fits.
- **No page scrolling** in a window at least 1024 px wide and 640 px high; the board takes the height that is
  left (373 px at 1366×700). In a smaller window the page scrolls: scoreboard, board, controls and strip,
  then the Agents.

**Why:**

- **A non-modal drawer** lets the reader pick Moves from the list while watching the board.
- **Tinted glass instead of the prototype's solid colour bars:** white text on the solid Model colours does not
  reach 4.5:1. *Replaced on 2026-12-13 by research design §33.5:* the prototype's own fills do reach it.
- **The scoreboard stays above the board in a narrow window,** because it says who is playing. The board is
  the first thing under it.

**Rejected:** polling the match score (only this Game's end changes it, and each read can refit the Ratings);
a separate announcement of every Move during playback (§11.2: a screen reader would be flooded).

### 11.5 The Referee's verdict, as built (#213)

**Decision:**

- **When it appears:** the verdict takes the strip's place once the Game has finished *and* the playback has
  shown its end. While the last Turns still play, the strip stays. After that the verdict stays when the
  reader steps back. "Show every Turn" / "Show the verdict" switches by hand at any time after the end.
- **States:** "Loading the verdict…" until the first answer; "The referee is reviewing the game" while there is
  no Evaluation set; an error with "Try again" when the sets could not be read; then the verdict. An aborted
  Game is never evaluated, so it keeps its strip.
- **Words:** "gpt-4.1-mini (White) played better", with ", but gpt-oss-120b (Black) won" or ", but the Game was
  drawn" when the better side did not win; "The two sides were evenly matched"; or "Play cannot be compared:
  Black has no judged Move". Below it both Accuracies, "–" for a side without one.
- **Turning point:** a button with the Move and its class symbol, which goes to that Turn. Of equal losses the
  first counts. Without one: "This Game had no single turning point."
- **The story of the Game** is the Winning-chances graph, moved here from the drawer, with a dashed line named
  "Turning point". It is as high as the strip, so the board keeps its size. Its title names the measure,
  and the axes have no titles of their own. Each point is a button whose label gives its value; the graph
  is one Tab stop, and ← / → take the focus along.
- **Move classes in the move list:** the symbol in the text colour, over a bar in the class's colour.
- **Waiting:** the viewer asks for the Evaluation sets every 10 s for up to 15 minutes (before: 5).

**Why:**

- **The verdict waits for the playback,** because it names the Move that decided the Game.
- **One graph, not two:** the same curve in the drawer and under the board would be two places to look.
- **The class colours are a bar, not the text,** because Blunder red on the dark panel is far below 4.5:1.
- **15 minutes:** the Referee needs about 2 s per position, so 5 minutes ended before a Game of 150 Plies or
  more was judged, and the verdict would have needed a reload.

**Rejected:** saying "reviewing" before the first answer (an old Game would flash it every time it is opened);
an animation that counts the Accuracies up (a screen reader would hear every number).

### 11.6 Home, as built (#214)

**Decision:**

- **Which Game:** the running Game of the Game queue; else the most recently finished one over all Experiments
  (`GET /api/games/latest`); else how to start, or why the Games already queued are waiting. An aborted Game has
  no result and is passed over.
- **A running Game** plays with the viewer's pace (§11.2) on a small board: "… is thinking…" or "… played e4"
  as the heading, then the last Move. When it is behind the real Game, it says by how many Turns. There are no
  playback controls, and ← / → do nothing here; "Watch the Game" leads to the viewer.
- **A Game that ends while it is watched** stays, plays its last Turns, and becomes the latest result.
- **Quoted words** belong to the last Turn shown, and their caption names the source and the Agent: "Message from
  gpt-4.1-mini · native-bare-v1 (White) on 1. e4". Its Message is preferred to its Reasoning.
- **Experiments, newest first:** the score of two Agents in the order they are listed; with three or more, who
  leads by Rating, with "so far" below 5 Games; then "3 of 6 Games played" and the Experiment status.
- **No polling beyond the Game queue's.** The rest is read again when the running Game changes.
- **Navigation:** Home is the first page in the bar; the Experiments list is at `/experiments`.

**Why:**

- **The last Turn's words, not the last words found:** an older quote beside a newer Move would look like its
  reason.
- **Newest first,** because the researcher continues the latest work; the Experiments page keeps its order.

**Rejected:** playback controls on Home (that is the viewer); the score in the Experiments list of the API (the
results endpoint already has it, and one failed score then leaves the other tiles intact).

### 11.7 Experiment detail as tiles, as built (#215)

**Decision:**

- **Order:** the scoreboard (two-sided for two Agents, ranked for three or more, §11.8), then the
  Experiment's name with its actions, then five tiles. A tile's whole surface is one link.
- **Addresses:** `/experiments/<id>/ahead`, `/games`, `/quality`, `/tools` and `/cost`. Another last part leads
  to the overview.
- **Closing goes back in the history** when the tile was opened from the overview, so opening and closing
  leaves no extra steps. A tile opened by its address is replaced by the overview.
- **Focus:** on the tile's title when it opens, on the tile when it closes. Escape closes a drawer or menu
  first.
- **Title rules.** An Agent is named by its Model, or by its full name when two Agents share a Model.

  | Tile | Finding | Neutral or even |
  | --- | --- | --- |
  | Who is ahead | Two Agents: more wins against the other. More Agents: the highest Rating, in whole points | "The score is level", "The top Ratings are level" |
  | Games | "3 of 6 Games played" | "No Games yet" |
  | Play quality | The higher Accuracy, from a gap of 2 points (the verdict's rule, §11.5) | "Play is evenly matched" |
  | Tool use | More tool calls per Turn, from a gap of 0.1 | "Tool calls per Turn are about even" |
  | Cost | "$0.42 spent" | "Nothing spent yet" |

  With a missing number the title is only the topic.
- **"So far"** is added below 5 Games. The count is that of the compared Agent with fewer Games. For play quality,
  the Games that await the Referee are taken off it. Home uses the same count for its leader.
- **In the tiles** are short numbers; the graphs and tables are in the opened tiles. The head-to-head bar is in
  both, and in the opened tile it is a graph with its data and downloads.
- **Agents and their setups** open in a drawer, beside "Queue Game pairs" and the Export bundle.
- **Nothing to show yet:** the first tile says what to do: queue Game pairs, wait for the first result, or
  create an Experiment with a second Agent.
- **Reading the results:** again when another Game has finished, and every 10 s only while a Game awaits the
  Referee or after a failed read. Before, they were read every 10 s while the Experiment was active.

**Why:**

- **The score, not the Rating, decides between two Agents,** because it is the number on the scoreboard above.
- **"So far" counts the Agent with fewer Games,** because a comparison is as weak as its weaker side.
- **All waiting Games are taken off,** because the API does not say whose they are; the careful word is the
  safe mistake.

**Rejected:** a tile in a dialog over the overview (the leaderboard needs the width, and a dialog has no address of
its own); loading the chart library for the overview's bars.

### 11.8 Ranked scoreboard for three or more Agents, as built (#216)

**Decision:**

- **A row** shows the Agent's place, Model, setup, wins–draws–losses, Rating, 95% interval and the provisional
  mark, in the Agent's colour. Agents whose Ratings are equal in whole points share a place. An Agent
  without a finished Game is last, with no place and no Rating: the API rates it at the prior, about 1500, which would
  put it above an Agent that lost.
- **Choosing:** a row is a button that stays pressed. One chosen row asks for an opponent; two show their match
  score and their bar with wins and draws in words, the higher ranked on the left. A third choice replaces the one
  chosen first. Pressing a row again, or "Clear", undoes the choice.
- **Not met:** two Agents without a finished Game against each other get a sentence that says so.
- **Place:** the head-to-head is beside the ranking and stays in view while a long ranking scrolls, so choosing
  never moves the rows. The scoreboard is on the overview only; the choice is kept while a tile is open.
- **The head-to-head matrix is gone.** Any two Agents can be chosen here, and the opened "Who is ahead" tile has a
  graph with every pairing and its data.

**Why:** an Experiment can have 16 Agents, so 120 pairings. A matrix of that size does not fit the screen, while one
pairing at a time is always readable.

**Limit:** a Model has two tints, so from the third Agent of one Model on only the setup's name tells them apart. It is
therefore always written in the row.

**Rejected:** the scoreboard above an open tile too (16 rows would push the tile off the screen); the choice in the
address (Compare, #223, is the comparison meant for sharing).

### 11.9 Games as mini matches, as built (#217)

**Decision:**

- **A mini match** is a Game pair: its score, then per Game the final position, who plays White, who won and how,
  both Accuracies and the advantage line. A Game without a partner is a "Single Game".
- **Pairs are derived** from the queue order: neighbours from the same position with swapped Agents, taken from the
  front. An Agent against itself never makes a pair.
- **The Agent on top** is the one the Experiment lists first, in every mini match and in the rows. It is also the
  left one in the score. The caption says who is ahead above and below the middle line.
- **The advantage line** has one step per Move, filled in the colour of the Agent that is ahead. It starts after the
  first Move, because the API has no judgement of the starting position.
- **Aborted Games** keep their place and their last position. The score counts only Games with a result, and the
  mini match says so.
- **Endings in words** name the Agents: "gpt-4.1-mini won: Llama-3.3-70B-Instruct tried too many illegal moves".
- **Pages:** 12 mini matches or 50 rows. The list opens at the running Game, else at the start, and never turns a page by itself. The
  view and the page are in the address, so Back from a Game returns to them.
- **The closed tile** shows the last three mini matches started, with advantage lines but without boards.

**Why:**

- **The same Agent on top,** because the Agents swap colours: White's view would turn the picture over between the
  two Games of a pair.
- **No boards in the closed tile,** because the overview must not download the board library (§11.6).

**Limit:** a Game queued alone directly before a pair, with the same Agents and position as the pair's second Game, is
taken as the first Game's partner. Nothing stored tells the two cases apart, and the results do not use these pairs:
the Rating's interval groups Games by its own rule (research design §12).

**Rejected:** storing the pair with the Game (old Games would need a guess anyway); small graphs with the chart library
(they show no values, and the Game viewer has the full graph).

### 11.10 Play quality, as built (#218)

**Decision:**

- **The closed tile** has one bar of move classes per Agent, with the Accuracy that the tile's title compares.
- **The opened tile** has three graphs side by side: move classes, the Accuracy of every Game, Illegal move attempts by
  move number. With up to seven Agents they fit one screen at 1440×900; with more, the first two grow.
- **Title rules.** The words "so far" and the neutral titles follow §11.7.

  | Graph | Finding | Even |
  | --- | --- | --- |
  | Move classes | More Blunders per 100 Moves, from a gap of 1 | "Blunders are about equally frequent" |
  | Accuracy of every Game | The lower standard deviation over an Agent's Games, from a gap of 2 points: "steadier" | "The Agents are about equally steady" |
  | Illegal move attempts | More attempts per 100 Turns, from a gap of 1 | "Illegal moves are about equally frequent" |

  When nobody has one, the title is "No Blunders" or "No illegal moves tried".
- **Early or late.** The third title adds "above all after move 10" (or "in the first 10 moves") when the two rates of the
  named Agent differ by at least 5 per 100 Turns, and it has played at least 20 Turns in both parts.
- **A dot** is one Game of one Agent, so a Game has two. It is a link to the Game. The line is the Agent's Accuracy over
  all its Moves, the same number as everywhere else; it is not the mean of the dots, because long Games weigh more.
- **The scale of the dots** starts at a multiple of ten at or below the lowest dot, not at 0. Dots that would cover each
  other are moved up or down, which carries no meaning.
- **Keyboard:** the dots are one Tab stop, and the arrow keys lead from dot to dot.
- **Below 5 judged Games** in the Experiment, each Agent's Games are listed as numbers that link to them.
- **Move classes** have their symbol on each part of a bar that has room for it. The order is that of the legend, and the
  numbers are in the bar's description, the tooltip or the data.
- **Colours:** the lines use the Model colours, as every other view does. Agents that would share a colour get different
  dashes. With more than five Agents, the four with the most attempts have their own line.
- **Downloads** have the finding as title, what the graph shows below it, and a file name that does not change with the
  finding.

**Why:**

- **The middle title is about steadiness,** because the tile's own title already says who is more accurate. The average
  hides whether an Agent plays every Game alike.
- **20 Turns in both parts,** because few Games reach move 30, and one attempt there would change the title.

**Limit:** the gaps are chosen by judgement, not by a statistical test. The titles describe these Games; the thesis must
not read them as significance.

**Rejected:** averaging an Agent's Games for the line (a second Accuracy next to the served one); a Tab stop per dot
(an Experiment can have hundreds); the scale from 0 (the dots would crowd into the right third).

### 11.11 Tool use and cost, as built (#219)

**Decision:**

- **The heatmap** is a table of calls per Turn, one row per Agent and one column per Tool, tinted in one hue by the
  share of its largest number. Its columns are every Tool an Agent was offered or called, in the Tool server's order.
- **Three kinds of nothing:** "0.00" is a Tool that was offered and never called, "not offered" a Tool the Agent's
  Harness does not have, and a dash an Agent without a Turn. A rate that would round to 0.00 is "<0.01".
- **A Tool called without being offered** keeps its number and "not offered" below it (research design §19).
- **Plain names** are in `toolNames.ts`: "Play a move", "Test a move", "Check a square". The real name is in the column's
  tooltip, and an unknown Tool is shown by it.
- **The closed tile** has the three most used Tools of up to four Agents, which leaves room for long names, and says how many Tools it leaves out. The
  column "All Tools", which the tile's title compares, is in the opened tile.
- **A routine** is the Agent's most common Tool sequence (research design §19) as a sentence, with its share of the
  Turns in percent and in numbers. Up to four others are listed below it.
- **Submitted moves in a routine:** the last call is "play". An earlier one is "have a move rejected", because a legal
  move ends the Turn.
- **Only a move to play:** when `submit_move` was every Agent's only Tool, the title is "The Agents could only play a
  move", and a sentence replaces the heatmap. The routines stay, because they show how often a move was rejected.
- **Otherwise the titles** keep the rules of §11.7.
- **Cost:** the opened tile has the closed one's bar, then the same numbers and tables as before (research design §20).

**Why:**

- **"Not offered" apart from 0,** because the thesis compares Harnesses with different Tools: not using a Tool is the
  Agent's choice, not having it is ours.
- **No comparison of calls when there was no choice,** because more calls then only mean more rejected moves.
- **All common routines stay in view,** because the most common one can be a small share of the Turns, or a tie.

**Limit:** the API does not say whether a Turn's last submitted move was accepted, so a Turn that ended in a Forfeit also
ends in "play". The tile says so. That is at most one Turn per Game.

**Rejected:** the offered Tools as a new API field now (Harness versions get their own list of Tools in #220; until then the
frontend reads them from the Tool sets; since #220 it reads that list); all nine Tools in the closed tile (the overview would no longer fit 1440×900).

### 11.12 Tools chosen one by one, as built (#220)

**Decision:**

- **One switch per Tool,** with its plain name and one plain sentence. The list comes from the API (`GET /api/tools`);
  the frontend only has words for it. A Tool it has no words for is shown by its real name and the Model's
  description.
- **"Play a move" is always on:** its switch is disabled, and the text says why.
- **The presets are a select above the list.** It shows the preset the switches equal at that moment, or
  "custom", which cannot be chosen.
- **What the Model is told** (real names and exact descriptions) is one click away below the list.
- **The comparison** has a table of every Tool either version offers, with "offered" or "not offered" for each.
  The Tool set name is no longer a row of the settings: two different custom choices would read "custom" twice.
- **A custom choice is listed by its Tools** where a Tool set's name was shown: in the list of versions and in an
  Experiment's setups.
- **If the Tools cannot be loaded,** the form says so and the version keeps the Tools it was made with.

**Why:**

- **Plain sentence first, exact text on demand,** because the researcher chooses by what a Tool does, but the thesis
  depends on what the Model reads.
- **A live preset name** shows at once whether a choice is still on the ladder of ADR-0009.

**Rejected:** a button per preset (twelve of them above nine switches); a warning about Llama's limit under `native`
(a rule about one Model in a form that has no per-Model fields; it is in `experiments.md`).

### 11.13 What you changed, as built (#221)

**Decision:**

- **A panel beside the form** lists the changes from the source version and stays in view while the form scrolls. In a
  narrow window it stands just above the Change note.
- **A setting shows both values** ("Temperature: 1 → 0.2"), a Tool says "switched on" or "switched off", and a text says
  "edited".
- **From two changes on, a warning** with the number. It has an icon and a border, and never blocks saving.
- **The list is a polite live region:** a screen reader reads it after what it is saying. The heading is outside it, so
  it is not repeated.
- **A Turn budget limit that was emptied is listed** as "empty", although it cannot be saved like that.

**Why:**

- **Always in view,** because the count matters at the moment of the next change, not at the Save button.
- **Counted in the browser,** because the draft is there and the list must follow every key. The API's comparison
  needs two stored versions.

**Rejected:** the edited lines of a text inside the panel (too narrow; the comparison shows them after saving);
disabling Save when nothing changed, as in the prototype (the issue asks only to say so). *Replaced on 2026-12-13
by research design §33.10:* Save is disabled until something changed, with the reason under it.

### 11.14 Asking for an Explanation, as built (#222)

**Decision:**

- **One switch in the Harness form,** "Ask for an Explanation with every Move", under the Tool-call protocol. Its
  description says what it adds, that it uses the `text` protocol, and in plain words that asking can change how a
  Model plays, so the version should be compared with one that does not ask.
- **Switching it on also chooses `text`** (research design §29). The protocol stays a free choice: a researcher can
  set it back to `native`, and the preview then shows the sentence under `native`. Switching it off leaves the protocol.
- **The change list counts two changes** when a `native` version is the source: the protocol and the Explanation
  ("Explanation: not asked → asked with sentence 1"), so the warning appears. The comparison names the setting in
  the same words.
- **The preview shows the exact prompt** with the sentence, rendered by the API as a Game sends it.
- **In the Game viewer** an Agent's reply text is labelled "Explanation" only when its Harness version asks for one,
  on every model call of the Turn; otherwise it stays "Message".

**Why:** the Explanation is only useful against a baseline that differs in that one setting, so the form names the
effect on play where the choice is made, and the change list shows that the protocol changed with it.

**Rejected:** locking the protocol to `text` while the switch is on (the spec asks for the sentence under both
protocols, and ADR-0007 keeps the protocol a researcher's choice); free text for the sentence (it is fixed and
versioned, so every Model gets the same words).

### 11.15 The remaining pages in plain words, as built (#224)

**Decision:**

- **"AI setup" on screen:** the top bar's page, its heading, the list, the comparison and the new-Experiment form call a
  Harness version an "AI setup". Its route (`/harnesses`), the code and the API keep their names. The buttons "New
  version from this" and "Export JSON" keep theirs: a new version of a setup is still a version.
- **An Agent is its Model and setup:** the Experiments list shows each Agent on its own line as "Model · AI setup"
  instead of its stored name; the Experiment's "Agents and setups" drawer still lists the names.
- **Exact terms in a tooltip:** a plain word that stands for a term of `CONTEXT.md` is a dotted-underlined button
  (`Term`). Its tooltip ("Exact term: Harness version.", with an optional sentence) opens when the word is reached by
  keyboard, pointed at with a mouse, or tapped, and closes with Escape, on leaving it, or with a second tap. While
  open it describes the word to a screen reader. It is used on the AI setups page, the new-Experiment form and two
  Models columns ("How it asks for Tools" for Tool-call protocol, "Last check" for Model-access check). A sorting
  column heading cannot hold one, because it is a button already, so "Tier" keeps its name.
- **Every load error says what to do next:** "… could not be loaded[: the API's reason]. Check that the API is
  running, then reload the page." (`LoadError`). Empty states say where to start: Spending links to "Create an
  Experiment"; the comparison asks for two setups and says what it will show.
- **Form errors stand at their field:** the Spending cap and the Game pairs of the new-Experiment form show what is
  wrong under the field and announce it as part of the field's description (#381); "Still needed" stays at the Create button.
- **The estimate names both Spending caps and their spend** before anything is created or queued, in the foreground
  colour, on the new-Experiment form and the "Queue Game pairs" form alike.

**Why:**

- **A tooltip that only opens on hover** reaches neither keyboard nor touch users, and the reader needs the exact term
  to match the screen with the thesis.
- **The Model and setup are what an Agent is;** its stored name is a label someone typed and may not say either.

**Rejected:** Radix's tooltip (opens on hover and focus, not on a tap); a popover dialog for one line of text (moves
the focus away from the word); renaming the route to `/ai-setups` (the code keeps the terms of `CONTEXT.md`).

### 11.16 Compare, as built (#223)

**Decision:**

- **A choice is an Agent in one Experiment** (research design §26). The page offers, per Experiment with a finished
  Game, one toggle button per Agent ("Model · AI setup"). The choices are in the address
  (`/compare?agent=<experiment id>.<agent id>&agent=…`), so a reload or a shared link shows the same comparison.
- **2 to 4, explained:** with none or one chosen the page says what to do; a fifth is refused with a sentence, and the
  four stay. An address with more than four compares the first four and says so; one that names an Agent it cannot
  find says how many were left out.
- **What differs:** a heading counts the differing settings ("4 settings differ"), and each differing row says
  "differs" in words beside its name, on a tinted background. The rows: Model, the three prompts, Tools,
  Tool-call protocol, asked to explain, temperature, reasoning effort, the five Turn budget limits and the opening suite.
- **Prompts in full:** each prompt is shown whole, one line per line; a line another chosen prompt lacks is marked
  "≠" and, for a screen reader, "Differs:".
- **Tools by name:** each choice lists its Tools in plain words (the exact name on hover) and says whether they are a
  preset or a custom choice, so two custom choices can be told apart.
- **How they played:** finished Games, Accuracy, best or great moves (a share of the judged Moves), Illegal move
  attempts per 100 Turns, model time per Turn and cost per Move, each from the Agent's row in its own Experiment.
  No Rating appears anywhere on the page.
- **Missing is not zero:** a missing number is a dash with its reason: "not judged yet" while the Experiment's Games
  await the Referee, "price not known" when a model call has no price, "not measured" otherwise.
- **Read with care:** a warning lists each Agent with fewer than 5 finished Games, and says when the Agents faced
  different opponents. Two chosen Agents of one Experiment that played each other count as having the same opponents.
- **The title is the finding** by the careful-wording rules: who plays more accurately (a gap under 2 points is
  "evenly matched"), with "so far" below 5 judged Games, and plain "Compare" while an Accuracy is missing.

**Why:**

- **The address holds the choice** because a comparison is something to come back to and to cite in the thesis.
- **Accuracy names the finding** because it is the one measure comparable across Experiments that does not count
  outcomes against a particular opponent; the same rule and gap as the Game viewer's verdict and the Experiment's
  play-quality title keep one meaning for "plays more accurately".
- **Whole-line marking** works for 3 or 4 prompts, where a two-sided diff does not; the AI setups page keeps the
  line diff of two versions.

**Rejected:** a bar chart per measure, as in the prototype (the numbers are few and a table reads them exactly);
silently ignoring a fifth click, as the prototype's toast nearly does; offering Experiments with no finished Game
(they have nothing to compare); suppressing the finding when the opponents differ (the rules do not ask it; the
warning stands beside it).

### 11.17 The final check of every screen, as built (#225)

**Decision:**

- **All 80 stories of the spec (#207) were checked in the running app**, with the fake Model, at 1440×900, 1366×700
  and 900×700 in both themes, against "Final mix". The result table is in the PR. Three stories did not hold and
  were fixed here (35, 77, 79); the rest held.
- **Numbers count when they change, not when a screen opens.** A match score (Game viewer, two-Agent Experiment)
  counts in whole points to its new value over 0.7 s when a finished Game changes it, easing out. A screen that
  opens shows its numbers at once.
- **Bars grow when they appear:** head-to-head, move-class and spend bars grow from their start over 0.75 s, as in
  the prototype; the spend bar also glides to a new width.
- **Panels glide** as built in §11.7 (the tile's view transition). Nothing else moves: the board's Move marks
  (§11.2), the theme switch's colour fade and the tile's lift on hover are the only other motion.
- **Reduced motion stops all of it:** measured with `prefers-reduced-motion: reduce`, no animation runs on the
  board, the tiles or the bars, and numbers jump.
- **Home's live board is 304 px wide**, as in the prototype, so the Experiments show at 1366×700.
- **Home never downloads the chart library:** the verdict's graph is loaded with the verdict. First load, gzip as
  served: 207 kB of JavaScript on every screen without a board or graph, 256 kB on Home with a Game (was 364 kB),
  366 kB in the Game viewer of a judged Game.
- **Contrast** was measured on every screen in both themes against the lightest pixel behind each text (text
  hidden, screenshot sampled): all app text reaches WCAG AA. Only the board's coordinates (react-chessboard's
  default colours, about 2.3:1) do not; left for a follow-up because it changes the board's look.
- **Removed:** the shadcn Tabs primitive (the Results tabs were replaced by tiles, #215) and the unused sidebar
  tokens (§11 rejected a sidebar).

**Why:**

- **Counting on change, not on entry,** because the story's reason is "so that I notice what changed". A number
  that counts up every time a screen opens shows false values for most of a second and is read aloud mid-count;
  a count after a Game ends draws the eye to the one number that moved.
- **Whole points only** while counting, so a win never passes a half point that reads like a draw.
- **Bars grow on entry** because a bar has no value to misread on the way: its numbers stand beside it in text.

**Rejected:** counting every number on every screen as the prototype does; "Final mix"'s bar charts on Compare
(§11.16).

**Open for the owner:** orange is both Llama's colour and the main button's tint in the dark theme, and in the light
theme the selected option is a white pill beside orange-tinted unselected ones. The screens to judge it on: the
Game viewer with Llama (orange edge) beside the "Play" button, Home's "See the Game" / "See the Experiment"
buttons, and Compare's Agent toggles in the light theme.
Also open: the board keeps react-chessboard's brown squares, where "Final mix" draws blue ones; changing it
would also be the moment to fix the coordinates' contrast.

### 11.18 Final mix's tokens, shell and controls, as built (#251)

Research design §33 decided that Final mix wins on the look, except the app's sizes (§33.4). This is the part every
screen stands on; the screens follow in #252–#263.

**Decision:**

- **Panels:** Final mix's fill (white 7% in dark), border (white 15%) and 22px padding; 20px between panels. A
  panel that opens something (the Experiment cards and tiles) lifts 4px with a lighter fill and border on hover; it
  does not move under reduced motion.
- **Page:** up to 1520px with 28px each side, so 1384px of content at 1440px (14px each side in a narrow window).
  `Page` gives the h1 and puts the screen's blocks straight on the background: no glass panel around the whole page.
- **Top bar:** the current page is a 10px rounded item, an orange outline on orange 22% (light: the white pill with
  a 1px `#b9400c` ring); the icons are Final mix's line icons at 16px. The theme pill (§33.1), the Game queue chip
  and the API status line (§33.2) stay; the theme pill's choice is white like any selected choice.
- **Controls:** the main button in Final mix's orange (20% fill, 56% edge); a plain button in white 8%; a selected
  choice (`aria-pressed`) white 22%, whatever its variant; pressed 96%, disabled 40%. The switch is 42×24 with an
  18px white knob that springs. Text inputs, text areas and selects have a 12px radius on Final mix's dark field.
  `Range` is a slider with a word under each end; `Warning` is Final mix's orange-edged box, read as a note; a
  toast (`useToast`) slides down at the top centre for 2.6 s and is announced as a status.
- **Focus:** a 3px outline 2px away, white in dark and `#141833` in light, on every control (`focus-outline`); a card
  with a covering link is outlined as a whole.
- **Model fills:** the four fills, their text colours and the tint fills of §33.5 are tokens
  (`bg-model-gpt-fill text-model-gpt-fill-text`, ...), written once for both themes.
- **Words:** sentence case on screen (§33.3); the Game queue now says "No game running" and "Stop after the current
  game".

**Why:** each value is Final mix's (review tables T, S, B); the light theme maps them as §33.13 says. Contrast was
re-measured over the glows (the table at the top of `index.css`).

**Rejected:** a white focus outline in light (invisible on the page, §33.13); Final mix's faint off track in light
(below 3:1 there; black 50% instead).

### 11.19 Model display and short names, as built (#252)

Research design §33.6 decided that a Lineup Model is shown by a display name kept with the Lineup. This is the part
the restyled screens (#253–#262) name Models and Agents with.

**Decision:**

- **Where the names live:** `LINEUP` (`domain/lineup.py`) gives each Model a display name and a short name
  ("GPT-4.1 mini" / "GPT", "Llama 3.3" / "Llama", "GPT-OSS 120B" / "GPT-OSS"). `GET /api/models` serves them as
  `display_name` and `short_name`; every Agent reference that names the Model (an Experiment's Agents, a Game's
  players, the listed and latest Games, the leaderboard, the cost by Agent, the spend by Model) serves them beside
  `model` as `model_display_name` and `model_short_name`, `null` for a Model outside the Lineup.
- **On screen** (`shared/lib/modelNames.ts`): a Model is its display name, or its deployment name outside the
  Lineup; an Agent is "display name · setup". No screen built so far has a place too tight for that or a badge:
  "short name, setup" and a badge's letter (the short name's first) come with the screens Final mix adds them to
  (Compare's rows, the Experiment cards' badges, #256–#259), which read the short name the API already serves.
  The Cost tile's Games name only their Agents, so their Models' names come from the Experiment's Agents. The setup is the Harness version's name where
  the screen has it, else the part of the Agent's name after its deployment name (`agent_name` makes every Agent's
  name that way); a name of another shape is shown as it is.
- **The deployment name** has a column of its own on Models, after the display name, and is one focus away in a
  `Term` tooltip (`ModelName`, "Deployment name: gpt-4.1-mini." rather than "Exact term": it is a name, not a
  glossary term) on the Experiments list, the Cost tile and Spending. Inside a button (the ranked
  scoreboard's rows) the display name stands alone: a button cannot hold the tooltip's own button.
- **Changed:** Models, the Experiments list, the new-Experiment form's Model choice, both scoreboards, the
  leaderboard, the head-to-head, mini matches, the play-quality and Tool-use graphs, the Cost tile, Spending, the
  Game viewer's titles and verdict, Home's latest Game and Compare. Not yet: the Game queue's line, whose running
  Game names its Agents by name only (`GET /api/queue`), so it still shows the deployment name.

**Why:** one list of names, in the backend, as §16 and §33.6 want. Reading the setup from the Agent's name keeps the
Agent references as they are: the name is made by one domain function, so its shape is a fact, not a guess.

**Rejected:** a setup name in every Agent reference (a wider API change for a value the name already holds); the
tooltip on every Model name (a button in every table cell and chart label for a value the Models page lists).

### 11.20 The board and thumbnails in Final mix's look, as built (#253)

Rows C1–C10 of the Final mix comparison (`docs/reviews/2026-12-13-final-mix-diff.md`) and research design §33.17.

**Decision:**

- **The board** (`GameBoard`): squares `#aab4ea` / `#4c5aa8` (`--board-square-light`, `--board-square-dark`, the same
  in both themes), 10px corners, no letters or numbers. The last move colours no square: the Move mark of §11.2 is
  the only highlight, and the screen-reader caption still names the last move.
- **An illegal try** is Final mix's red line (`--board-illegal-try`, `#ff5d50`, width 0.14 of a square) from the
  centre of the piece's square to the centre of the square tried, with an X there, drawn in the board's own overlay;
  react-chessboard's arrows are left to the Referee's best move.
- **A Move being played** slides in 550ms with Final mix's easing (`cubic-bezier(.3,.7,.2,1)`), leaves a 28% ghost on
  the square it left for 1.7s and fades the piece it took (on its own square, also after en passant) over 300ms. All
  three are divided by the playback speed; under reduced motion none of them runs.
- **Frames:** the Game viewer's board in `board-frame` (12px padding, 22px radius, Final mix's white glass, border
  and shadow), Home's in the larger `board-slab` (14px, 30px). The light theme uses its own glass for them
  (`--board-frame*`); Home's board size stays as built until #256.
- **Thumbnails** (`BoardThumbnail`, features/experiments): a 52px SVG drawn from the FEN, 5px corners, the same
  blues, the pieces as Unicode glyphs (White's white with a dark edge, Black's dark), named "Game N: final position".
  The closed Games tile shows one beside each Game; the opened tile keeps react-chessboard. The overview never
  imports the board library (tested).
- **Words:** the Games tile's states are in sentence case ("Loading the games…", "Open this tile to queue game
  pairs.").

**Why:** Final mix's board, as §33 decided; the thumbnails as pictures so the overview stays light (§11.9, ADR-0014
amendment).

**Rejected:** keeping react-chessboard's arrow for an illegal try (an arrowhead and translucent red, not Final mix's
line and X); a coloured square under the Move mark (two marks for one move).

### 11.21 The Game viewer in Final mix's look, as built (#254)

Rows D1–D10 and G1–G14 of the Final mix comparison (`docs/reviews/2026-12-13-final-mix-diff.md`) and research design
§33.4–§33.7 and §33.16. The drawer (G15) is §11.22.

**Decision:**

- **Scoreboard** (shared `Scoreboard`, also on the two-Agent Experiment): edge to edge of the window under the top bar
  (the shell drops its top padding when a `data-full-bleed` element is on the page and clips horizontal overflow),
  `1fr 190px 1fr`, 104px high (72px under 800px tall), square corners. Each side is its Agent's solid fill
  (`agentFill`, §33.5) with the display name in Barlow `clamp(30px, 4vw, 56px)` and "White, <setup>" under it; the
  names line up with the page (`max(28px, 50vw − 760px)`). The middle is white with the score in Barlow 54px,
  "Match score" and the Game's state. The side not thinking takes `saturate(.7) brightness(.84)` over .5s.
- **Layout:** Final mix's grid `minmax(250px, 1fr) | board | minmax(250px, 1fr)` with 20px gaps, 12px in a window
  under 800px tall, so the board stays readable (over 340px) at 1366×700 under the taller dock. The Agent panels are
  centred beside the board, at least `min(100%, 350px)` high and at most the row, padding 22px; a thinking panel takes
  its Model's colour as border and a `0 0 44px -10px` glow.
- **Panel content:** a 14px muted heading, "Move 8, thought for 3.9 s" (the real time) or, while the Turn is decided,
  "Move 8, thinking" and three 7px dots bouncing in the Model's colour (still under reduced motion), which is also the
  name of the panel's status; "Waiting for its first turn" before one. Then the words under a small label
  ("Explanation") in Bricolage 500 at 18px, and the steps as a timeline (`HowItDecided`): a 9px dot per step in the
  Model's colour joined by a 1px line, what the Tool answered under the step (`describeStep`), an illegal try a
  pink `--illegal-try` (`#ff8a80`) diamond, and last, in bold with a white dot ringed in the Model's colour, "Played Qe7",
  "Forfeited the game: illegal move limit" or "Aborted by an infrastructure failure…". The accepted `submit_move` is
  that last step, not a step before it.
- **Dock:** 144px high, radius 24px, padding 10px 22px. Left, 336px wide: "Move 7: Llama plays Qe7" in bold
  ("The game begins" before the first; "forfeits" for a Forfeit), under it "Live", "3 turns behind the real game" or
  "Game over", then the controls: previous and next as round icon buttons, play and pause as a round icon button in
  the main style named "Play" / "Pause", the speed and "Jump to live". Middle: the strip or the verdict. Right: "Moves
  and details" and "Show every turn" / "Show the verdict".
- **Strip:** a 76px label column per row with a 24px piece (♔ / ♚ on `#8590d0`, named "White" / "Black") and the
  Model's short name (`sideShortName`: the colour when both sides play the same Model); per Turn a column of 6px
  blocks, radius 2px, gap 2px, a block per step and one more for the Move, at most five a stack; unseen Turns at
  25%; an illegal try hollow, outlined in `#ff8a80` (§33.16); the current Turn ringed in white. The column's name is
  "1. e4: 1 step, 1 illegal try", and its pointer title the steps in words ("2. Nf3: Tested Nf3: the opponent has
  27 replies, played Nf3"), as Final mix's lane titles do; the caption "Each column is a turn, each block a step. A hollow red block is an
  illegal try", with "illegal try" a `Term` for Illegal move attempt.
- **Verdict:** grid `minmax(230px, auto) 1fr`, gap 26px. Left: "Referee's verdict" (muted), an h2 at 20px
  ("GPT-4.1 mini played better", the side added only when both play the same Model), "96% accuracy against 90%" (the
  better side first, whole numbers counting up from 0 for the eye, the final words for a screen reader), and the
  turning point as a button, "Turning point: Llama plays b5 on move 9". Right: the story of the game on Recharts, a
  white line over a baseline, the area above in White's colour and below in Black's at 35%, "GPT ahead" and "Llama
  ahead" at the top and bottom, the turning point a white dot ringed in the colour of the side that lost it. Every
  point stays a button with its value in its name, one Tab stop (§11.5).
- **Reviewing:** Final mix's 26px spinner and the h3 "The referee is reviewing the game" over "Checking 17 moves", the
  Game's number of Moves (§33.7); "Loading the verdict…" until the first answer.

The colours Final mix uses only here (the illegal-try pink, the lane piece, the scoreboard's white middle and its text,
the white dot of a Move) are tokens in `index.css`, the same in both themes. The Move appears in the timeline once its
Turn is complete, not while it is replayed, as in Final mix.

**Why:** Final mix's look, as §33 decided, with the accessibility rules of §33.16 kept in effect and the app's type
sizes (§33.4).

**Rejected:** the story filled in one Model's colour (Final mix's example only had GPT ahead; two colours cut at the
baseline say who was ahead for any game); the verdict's h2 at the app's 24px (it does not fit the dock beside the
story); a separate "Steps" heading (Final mix has none: the list keeps "Steps" as its accessible name).

### 11.22 The Game viewer's drawer in Final mix's look, as built (#255)

Row G15 of the Final mix comparison (`docs/reviews/2026-12-13-final-mix-diff.md`) and research design §33.8.

**Decision:**

- **The drawer** (`DetailsDrawer`): still the non-modal `Sheet` on the right under the top bar, now 440px
  (`min(440px, 94vw)`), radius 24px on the left, padding 22px, Final mix's near-opaque `--drawer` fill (`#1d2350f5` in
  dark, white 96% in light), sliding fully in from the right over 0.4 s on Final mix's curve (still under reduced
  motion). The title "Moves and details" and a round "Close" button with an X share the top row.
- **From top to bottom:**
  1. **The moves** (`MoveList`) in Final mix's grid `34px 1fr 1fr`: the move number, then White's and Black's Move,
     one list item per move number. The current Move is on `--move-current` (Final mix's `#f9731650`, the same in both
     themes; the foreground on it is 13.6:1 in light and 9.4:1 in dark) and keeps `aria-current`. Each button is still
     named "1. e4" / "1… e5": the number before the Move is screen-reader text, since the row shows it once; each
     row is a subgrid, not `display: contents`, so it stays a list item for screen readers. Under the list the key
     to the symbols (`MoveClassKey`, built from `MOVE_CLASSES`, which now carries Final mix's short word per class),
     "!! great, ★ best, ?! inaccurate, ? mistake, ?? blunder", with the two classes Final mix's example game did not
     need and "inaccurate" a `Term` for Inaccuracy; or, before the referee has judged the game, "The referee
     marks good and bad moves when the game is over."
  2. **"Technical details of Qe7"**, named after the chosen Move and closed at first, holding the whole Turn trace
     as before (statistics, Turn message, Notes, the timeline of model calls with their raw requests and responses,
     tool calls with their arguments and results, Infrastructure events). It stays open while the reader steps from
     Move to Move.
  3. **"Referee"**, a small group once an Evaluation set exists: the switch "Show the best move", off at first, and
     the "Evaluation set" choice only when the Game has more than one.
  4. **"Game summary"**, a closed disclosure with the result, how the Game ended and the totals per Agent.
  5. **"Download PGN"** at the foot.
- **Words** in sentence case (§33.3): "The referee has not reviewed this game yet.", "The referee's evaluation sets
  could not be loaded: …", "Cut to the note length". "Illegal tries" replaces "Illegal move attempts" in the Turn
  statistics and the summary, as a `Term` naming the exact term.

Both disclosures use one small `Disclosure` component (a chevron and the title over a Radix `Collapsible`), and the
page composes both. The rows of the grid come from `movesByNumber` in `replay.ts`, tested without rendering.

**Why:** §33.8: Final mix's look and order, with every ability of stories 26, 33 and 34 kept.

**Rejected:** the Technical details inline under the chosen row of the grid (the trace is wider than a grid cell, and
the list would jump while stepping); the Referee group shown with an empty switch before any Evaluation set (there is
no best move to show).

### 11.23 Home in Final mix's look, as built (#256)

Rows H of the Final mix comparison (`docs/reviews/2026-12-13-final-mix-diff.md`) and research design §33.3, §33.4 and
§33.14. What §11.6 says about which Game is shown, how it plays and when the Experiments are read again still holds.

**Decision:**

- **The result stands on the background** (Final mix's `.hero`): no panel, a grid `1fr min(46vh, 430px)` with a 7vw
  gap and Final mix's padding `3vh 4vw 5vh` on wide windows; on narrow ones the board comes first.
- **Above the headline,** "Live now" with Final mix's 9px dot whose ring grows and fades every 1.6 s (still under
  reduced motion), then "· 2 turns behind the real game" while the viewer is behind. A Game that is over says
  "Latest result · 13-12-2026 13:32" instead.
- **The headline is the page's h1** at the app's 30px (§33.4), in Final mix's words, by the Model's display name:
  "Llama 3.3 is thinking", "GPT-4.1 mini played Qe7", "Llama 3.3 won by checkmate", "GPT-4.1 mini won by forfeit
  (illegal move limit)", "Drawn by stalemate". The name is a `ModelName`, so the deployment name is one focus away.
  When both sides play the same Model, the name would not tell them apart, so the headline says "White" or "Black".
  While no headline is shown (loading, a load error) a screen-reader-only h1 "Home" holds its place; with no Game
  yet the h1 is "No game has been played yet" or "The first game is waiting to start".
- **Under it, the quoted words** of the Turn shown, in one muted line of at most 46 characters' width: "GPT-4.1 mini
  on 1. e4: “I take the centre.”"; "GPT-4.1 mini, reasoning, on 1. e4: …" when only the Model's Reasoning is there.
- **Two buttons:** "Watch the game", the main one, for a running and a finished Game alike, and "See the match", plain,
  to the Experiment.
- **The board** in Final mix's larger frame (`board-slab`, §11.20) at `min(46vh, 430px)`, 414px in a 900px-high window.
- **"Your experiments"** (h2) with a plain "New experiment" at its right (§33.14), 14px above the cards.
- **Each card** (Final mix's `.tile`): a 38px badge per Agent with the first letter of the Model's short name on its
  solid fill (§33.5), the second Agent of one Model on the tint fill; the match score at the right in the scoreboard
  font at 32px, or in small muted words when there is no score ("No score yet", "Claude baseline leads so far"); the
  name as an h3 whose link covers the card; and one muted line: "A game is live. 3 of 6 games played, 1 aborted",
  "Idle. 4 games played", "New. No games yet". The badges are hidden from screen readers; each carries the Agent's
  name as screen-reader text. Final mix's hover (a lighter fill, a stronger edge, 4px up) is §11.18's `panel-hover`.
- **Words** in sentence case (§33.3): "Current game", "Loading the game…", "The latest game could not be loaded",
  "There are no experiments yet."

**Why:** §33: Final mix's layout and words, at the app's sizes. The Agents' line, the result line and "Last Move: …"
of §11.6 are gone because Final mix shows none of them: the headline names the Move or the result, the quote names
the Move it is about, and "See the match" leads to the Agents and their setups.

**Rejected:**

- **"Game 7 is live"** (Final mix's words): the Experiment list of the API counts Games by status, not by number, and
  deriving the number from the counts would be wrong whenever the queue does not run an Experiment's Games in order.
  "A game is live" says the same without a number that could be false.
- **"See the game" for a finished Game:** the acceptance names one main button, and the Game viewer replays a
  finished Game, so "Watch the game" is true for both.
- **A `Term` on "match"** in "See the match": a link cannot hold the tooltip's button (§33.6, as built in #252).
- **A second h1** beside a hidden "Home": one h1 per page, the headline, as in Final mix.

### 11.24 The Experiment overview in Final mix's look, as built (#257)

Rows E1–E10 of the Final mix comparison (`docs/reviews/2026-12-13-final-mix-diff.md`) and research design §33.9,
§33.11, §33.16, §33.17. The opened tiles are #258.

**Decision:**

- **Scoreboard (E1):** under each Model "73% accuracy" (the Accuracy rounded, Final mix's words), under the score
  "3 games played". The setup is named before the accuracy only when both Agents play the same Model.
- **Title row (E2, §33.9):** the name as the page's h1 (30px, §33.4), nothing under it; at the right "Watch game N"
  (an outline link to the Game viewer) only while a Game of the Experiment is running, "Agents and setups", and the
  main "Play more games", which opens the Games tile with the queue form and its estimate. The drawer starts with the
  status (a `Term` for Experiment status) and the Opening suite, then the Agents table, and ends with "Download export
  bundle".
- **Grid (E3):** twelve columns, gap 20px; who is ahead in columns 1–4 down both rows, Games 5–8 and play quality 9–12
  above, tool use 5–10 and cost 11–12 below; rows `minmax(280px, 52svh − 187px)` and `minmax(245px, 48svh − 187px)`,
  290px and 280px in a window under 800px tall. Two columns on a tablet, one on a phone, as before.
- **Tile heading and body (E4, E5):** the finding alone as the h2 (the topic stays the group's accessible name), the
  open icon at 19px with a 1.8 stroke; the heading keeps the app's 20px/600 rather than Final mix's 21px/650 (§33.4); the body centred in the space the heading leaves (the Games tile spaces its
  matches evenly).
- **Who is ahead, two Agents (E6, §33.11):** a legend (a 10px square and the name at each side), then four measures,
  each a centred label over two 12px bars growing outwards from the centre with the number at the outer end:
  Accuracy (%), best or great moves (% of judged moves), illegal tries per 100 turns (a `Term` for Illegal move
  attempt) and average thinking time per move (seconds, one decimal). Accuracy and the share are drawn out of 100;
  the other two against the larger value, but at least 10 illegal tries per 100 turns and 1 s, so that a tiny gap
  (0.1 against 0) does not fill a bar. The win bar and the Ratings moved to the opened tile. Three or more
  Agents: unchanged (§11.8).
- **Games (E7, §33.17):** the two latest started mini matches, newest first, each under "Mini match N" (or "Single
  game") with the score at the right in Barlow 25px; then per Game the 52px picture of its position beside its ending
  in words ("Llama 3.3 won by checkmate", the app's 14px rather than Final mix's 13px, §33.4; two lines at most), which links to the Game viewer as "Game 19: …",
  and its 24px advantage line.
- **Play quality (E8, §33.16):** per Agent its name (14px, §33.4) and a 24px bar of parts 2px apart with 3px corners, the
  class symbols kept on the parts; under both a key of 10px squares in Final mix's words with the symbols ("Great !!",
  "Inaccurate ?!", a `Term` for Inaccuracy). The Accuracy left the tile: it is on the scoreboard.
- **Tool use (E9):** the heatmap's cells stand 3px apart with 6px corners, 14px/600, tinted in GPT's blue
  (a token of its own, `--heatmap`, `#5f82f5` in dark and `#3a5fdc` in light, so a change of the Model colour does not
  restyle it by accident) from 10% to 50% by their share of the largest rate, in the opened tile too (§33.15); a Tool not
  offered and never called has no tint. "Uses per turn" under it is a `Term` for Tool calls per Turn.
- **Cost (E10):** the 10px meter fills in the text colour (white in the dark theme) on a 12% track of it, with
  "0.1% of the $10.00 spending cap".
- **Words** in sentence case (§33.3): the tile findings ("3 of 6 games played", "makes more tool calls per turn"), the
  next steps before a result ("No games yet. Play games in pairs: …", "Play games", "New experiment"), "Loading the
  experiment…".

**Why:** §33.9 and §33.11: Final mix's look, with stories 47, 55 and 56 kept in the drawer, the queue form and the
opened tile.

**Rejected:** a second queue form in a dialog behind "Play more games" (two copies of one form); the setup always on
the scoreboard (Final mix leaves it out, and the drawer has it); a common scale for all four measures (illegal tries
and seconds have no ceiling).

### 11.25 The opened tiles in Final mix's look, as built (#258)

Row E11 of the Final mix comparison (`docs/reviews/2026-12-13-final-mix-diff.md`) and research design §33.11 and
§33.15: Final mix's part of each opened tile first, every ability of §11.7–§11.11 and §20 after it.

**Decision:**

- **The pane:** the finding alone as the h2 (the topic label above it is gone), and at the top right Final mix's 42px
  round close with an X, still a link named "Back to overview" that Escape and the browser's Back also close.
- **Who is ahead, two Agents (§33.11):** a sentence written by fixed rules (`aheadSentence`): which of three measures
  the leader by score leads ("plays more accurately", "finds best or great moves more often", "tries fewer illegal
  moves"), each by at least the even gap the titles use (1 point for the share of best or great moves, which no title
  compares), or "wins more games, though not on these measures", or "The score is
  level"; then "N games is a small sample, so this could still change." below 5 Games, else "Based on N games between
  them.". Under it the score in Barlow 100px and the measure bars of the closed tile, both at most 820px wide; then the
  win/draw/loss bar with its data and downloads (§11.7); then the full leaderboard. Three or more Agents: unchanged.
- **Games (§33.15):** the switch "Mini matches" / "One row per game" as two outline buttons with `aria-pressed` (white
  when chosen). Each mini match card: its two Agents with the score between them in Barlow 30px; per Game the Agent
  playing Black with ♚ and its points (1, ½, 0) above the board, White's with ♔ below, the side also in screen-reader
  words; then the ending in words, the "Game N" link, the Accuracies and the advantage line. Kept: the pages, the view
  and page in the address, opening at the running Game, aborted Games and "Single game".
- **Play quality:** the three graphs side by side, each finding now an h3 (as Final mix's `.q3 h3`); kept: numbers
  instead of dots below 5 judged Games, the keyboard path and the downloads.
- **Tool use:** "How many times each tool is used per turn. Brighter means more." over the heatmap (one blue, 14px
  muted Tool names, "All tools"); per Agent "The usual routine of …" as chips joined by "then" (`routineSteps`) and "In
  50.0% of its turns (3 of 6)"; the other routines as smaller chip rows with their shares; the note on "Play" under
  both.
- **Cost:** a sentence on what the queued and running Games cost at the pace so far (`costPace`: the spend over the
  finished and aborted Games, times those left; none without both), the 16px meter, "$0.4213 of the $10.00 spending
  cap (4.2%)", then a bar per Agent (`130px 1fr 64px`, in its Model colour, against the largest spend); then the moves,
  turns and cost per move, and the tables "By agent" and "By game". A bar per Agent rather than per Model: two Agents
  of one Model would otherwise share a bar, and with two Models, the usual case, the two are the same.
- **Words** in sentence case (§33.3) throughout the opened tiles, their graphs, notes and table headers ("Cost per
  move", "Tool calls / turn", "Move classes per agent"). Exact terms that stay in lower case ("illegal move attempts")
  need no `Term`; "illegal tries" in the measure bars keeps its `Term`. The who-is-ahead sentence is plain text, like
  the tile titles ("tries the most illegal moves"), so it holds no `Term`. Final mix's "finds the best move more often"
  became "best or great moves", which is what it counts.

**Why:** §33.15: Final mix and the built tiles show mostly the same content, Final mix less of it; its look and order
come first and the stories keep the rest.

**Rejected:** a `BoardThumbnail` instead of the board in the opened cards (§33.17 keeps the board library here, and
the boards are large enough to read); Final mix's "$0.31 of the $10 limit" without the share (the share is what the
closed tile shows); a pace figure from the Price table (the spend so far is what the reader can check); a model-written
sentence for who is ahead (findings come from fixed rules, product design §11).

### 11.26 Compare in Final mix's look, as built (#259)

Rows P of the Final mix comparison (`docs/reviews/2026-12-13-final-mix-diff.md`) and research design §33.12 and
§33.21. It keeps every ability of §11.16 and changes its look and words.

**Decision:**

- **The choices** (`AgentPicker`): under the title, Final mix's subtitle "Choose 2 to 4, from any experiment.", which
  also names the group of choices. Under it one group per Experiment with a finished Game, newest first (the API
  lists them oldest first), each headed by the Experiment's name as a small muted label. Each Agent is Final mix's
  button: a 10px colour dot and "short name, setup" ("GPT, native-bare-v1"), 10px apart; a chosen one is white 22%
  (the button's `aria-pressed` look, §11.18) and its dot takes the colour it has on the rest of the page.
- **Fewer than two:** removing the second-to-last choice is refused with the toast "Keep at least 2 to compare"
  (the app's toast, announced as a status), and both stay. A page opened with one says "Choose at least one more to
  compare." and with none "Nothing is chosen yet."; a fifth choice is still refused with the sentence "You can compare
  at most 4. Remove one before you add another." (#223's criterion; the ticket asks the toast only of the removal).
- **Two panes** side by side from `lg` (`1.15fr 1fr`, 20px apart), one above the other below it: "How they played" on
  the left, "N things differ" on the right, each a glass panel.
- **How they played** (`PlayBars`): per measure an h3 of 15px and, per choice, a row `130px 1fr auto`: the choice's
  name (muted, wrapping rather than cut off, since real setup names are longer than Final mix's examples), a 12px bar
  in the choice's colour, the value in semibold. The measures: Finished games, Accuracy, Best or great moves,
  "Illegal moves tried, per 100 turns" (a `Term` naming Illegal move attempt), Average time per move, Cost per move.
  Accuracy and the share of best or great moves are drawn against 100; the others against the largest value shown.
  A missing value draws no bar and says why ("— not judged yet", "— price not known", "— not measured"). The bars are
  only for the eye; a screen reader hears "GPT, native-bare-v1: 72.5" per row, the list named by its measure.
- **N things differ** (`SetupTable`): Final mix's table, a column per choice headed by its dot and name. The rows
  Model, Tools, Asked to explain (a `Term` naming Explanation), Randomness (the temperature) and Prompt (the system
  prompt in full, in the text font, its changed lines marked "≠" and, for a screen reader, "Differs:"). A differing
  row's values are in weight 650, the others 400, and its header adds ", differs" for a screen reader. **Tools** is one
  phrase: "Play a move only", or "3 of 9, including see the board and test a move", naming the first two Tools after
  "Play a move" in the Tool server's order (the count never above 9, even with a Tool newer than the frontend); the
  full list of plain names and the preset or custom choice are in its tooltip ("Tools: Play a move, See the board,
  Test a move. A custom choice."), so two custom choices can still be told apart. A closed **"Technical details"**
  row opens the other ten settings (Turn message, the reminder, Tool-call protocol, reasoning effort, the five Turn
  budget limits, the opening suite) in the same table, and says how many of them differ ("Technical details, 1
  differs", "…, 2 differ").
  The heading counts every differing row, open or not: "4 things differ", "1 thing differs", "Nothing differs".
- **The warning** under the table is Final mix's warning box (`Warning`) with Final mix's words: "GPT, native-bare-v1
  has played only 3 games." for each choice under 5 finished Games ("… has not finished a game yet." for none), and
  "These setups faced different opponents, so treat small gaps with care."
- **A choice's name** outside the buttons is "short name, setup", with " in <Experiment>" only when two choices would
  otherwise read the same (§33.21). The title keeps its rules (§11.16, K1) and names a choice by its Model when no
  other choice has that Model, else by the same name ("GPT, native-bare-v1 plays more accurately so far").
- **Words** in sentence case (§33.3): "Loading the experiments…", "The address names 1 agent that is in no experiment
  with results, so it is left out.", "No results yet … play its games …", "New experiment".

**Why:** §33.12 and §33.21: Final mix's look and words, with every setting, the full prompt, the address and the
cautions of #223 kept. The Tools phrase names the first two Tools in the server's order because a rule must pick them
for any set; Final mix's example picked the two its story needed. "Finished games" stays the first measure because the
reader needs the sample size before the rates.

**Rejected:** a toast for the fifth choice too (not decided; the sentence of #223 stays); cutting long names with an
ellipsis (the reader loses the setup that tells two choices apart); a `Term` on "Average time per move" (it measures
the Turn that chose the move, one per move, so the plain word is exact enough).

### 11.27 AI setups: the list page and the three-pane form, as built (#260)

Rows A of the Final mix comparison (`docs/reviews/2026-12-13-final-mix-diff.md`) and research design §33.10 and
§33.19. It keeps every ability of §7, §11.12–§11.14 and moves the form to an address of its own.

**Decision:**

- **`/harnesses`** ("AI setups"): the main button "New AI setup" at the right of the title (`Page`'s new `action`),
  the sentence with the `Term` on "AI setup", the comparison of two setups and the list. "New version from this" is
  now a link to `/harnesses/new?from=<id>`, keeping the setup's name for a screen reader.
- **`/harnesses/new?from=<id>`** ("New AI setup", with Final mix's sentence "A setup is everything a model is given:
  its prompt, its tools and its limits."): three panes `1fr 1.05fr 310px`, 20px apart, top-aligned, one above the
  other below `lg`. An address naming no setup says "No AI setup has this address." with a link back. Without `from`
  the page asks which setup to start from, newest first, until §33.20 is built (#261).
- **The form pane:** Name; "Prompt" (the system prompt, in the text font); the switch row "Ask for an explanation"
  with "One or two sentences with every move." and the caution of §11.14 under it, the switch at the right;
  "Randomness", the `Range` slider over the API's temperature range (0–2) with "Predictable" and "Surprising";
  a closed "Technical details" holding the Turn message template and the reminder (monospace), the Tool-call protocol,
  reasoning effort, a switch "Provider's default randomness" (temperature `null`; the slider then reads "Provider's
  default") and the five Turn budget limits. A problem with a field there, found on save or refused by the API, opens it.
- **The Tools pane:** h2 "Tools" with "N of M on" at the right; three base-set buttons "Move only", "See the board",
  "See and test moves" (pressed while the core Tools equal that set; pressing one keeps the Tools outside the base
  sets as they are); the line "Equals preset calculate+memory" or "Custom choice"; one row per Tool with a line above,
  its plain description under the name, the switch at the right; "Play a move" says "Always on". A Tool switched away
  from the source has a 3px mark at its left (`changed-mark`: `#ffb27d` dark, `#b9400c` light) and, for a screen
  reader, "Changed from <setup>." in its description. "What the model is told about these Tools" stays under the list.
- **The "What you changed" pane:** h2, "Compared with '<setup>'", one row per change with a line above in Final mix's
  words ("Added 'Leave a note'", "Removed 'See the board'", "Edited the prompt", "Now asks for an explanation", "No
  longer asks for an explanation", "Randomness is now 1.2", "Model calls is now 150"), the warning box from two changes
  on; "Why this change?" (the Change note, required, its hint naming the exact term in a `Term`); "Preview what the
  model reads" with the preview under it; the full-width "Save AI setup", disabled until something changed and the note
  is written, with the reason under it ("Change something and write why first.", "Change something first.", "Write why
  first."); "Cancel". Save and Cancel return to the list; a save says "Saved <name>." in a toast.

**Why:** §33.10 and §33.19. The base sets cover the twelve presets with the layer Tools' own switches; "outside the
base sets" rather than a fixed list of layer Tools keeps the rule right for a Tool the frontend does not know.

**Rejected:** a link from "New AI setup" to the newest setup's form (it would copy that setup's choices, the opposite of
§33.20); the slider alone (no way to choose the provider's default); a disabled "Play a move" switch (Final mix's
"Always on" says it without a control that does nothing).

### 11.28 AI setups from zero, as built (#261)

Row R1 of the Final mix comparison and research design §33.20. It replaces §11.27's "which setup to start from" list.

**Decision:**

- **`/harnesses/new`** without `from` (where "New AI setup" leads) is the same three-pane form, named "New AI setup",
  filled with the starting values of `GET /api/harness-versions/starting-values`: a neutral prompt, the standard Turn
  message template, `text`, "Move only", no Explanation, the provider's default randomness and the default Turn budget.
  While they load the page says so; if they fail, `LoadError` says "The starting values could not be loaded."
- **The Tools pane** is as in §11.27 but without marks: there is no source to differ from.
- **The side pane "This setup"** replaces "What you changed": h2 and a four-row summary (a `dl`, a line above each
  row, the value at the right): "Tools" (`N of M`, counting "Play a move"), "Tool-call protocol", "Randomness" (the
  number or "Provider's default") and "Explanation" ("Asked for" or "Not asked for"). It follows the form as it changes
  and has no change count and no warning.
- **The note** is "Why this setup?", required, with the same hint and `Term` as "Why this change?". "Save AI setup" is
  off only until it is written ("Write why first."). The version is sent without `based_on_id`, stored as the root of
  a new lineage, and the list shows it as "First version".

**Why:** §33.20. One form with two side panes keeps every field, check and preview the same for both ways in.

**Rejected:** a separate form for a setup from zero (two copies of the same fields); counting changes from the
starting values (they are not a setup anyone chose, so "what you changed" from them says nothing).

### 11.29 Models, Spending, Experiments and the new-Experiment form in Final mix's patterns, as built (#262)

Section O of the Final mix comparison (`docs/reviews/2026-12-13-final-mix-diff.md`) and research design §33.18. The
four pages Final mix does not draw now use the patterns it draws elsewhere, at the sizes of §33.4, in sentence case
(§33.3).

**Decision:**

- **Models** (`/models`): h1 with the subtitle "The models KingsTurn can play, what they cost, and whether they answered
  the last check." (`Page`'s new `subtitle`). One card per Model in three columns, as Home's: the 38px badge in the
  Model's fill (`ModelBadge`, shared with Spending), the display name as h3, a muted line ("Non-reasoning · tier 1 ·
  OpenAI"), then key–value rows with a line above each: "How it asks for tools" and "Last check" (each a `Term`),
  "Price per 1M tokens (in / out)" with its price table and "unverified" under it; "Deployment: gpt-4.1-mini" at the
  foot. Each card is an `article` named by the Model, so a screen reader can jump between them.
- **Spending** (`/spending`): subtitle "Where the credit went."; a top pane with "$3.50 of the $60.00 spending cap
  (5.8%)", the 16px meter, the price table line and the unpriced model calls in the warning box (`Warning`). Then two
  panes side by side: "By experiment" (the name as a link, the 10px meter against its own cap, "$0.12 of $5.00
  (2.4%)") and "By model" (badge and display name, a bar of its share of the spend in the Model's fill, "$2.25
  (64.3%)", "1,200 model calls"). `SpendMeter` moved to `shared/components` for it. The empty state keeps its link,
  now "Create an experiment".
- **Experiments** (`/experiments`): "New experiment" as the main button beside the title; the table in one glass
  panel; "Loading the experiments…"; the empty state links to "Create an experiment".
- **New experiment** (`/experiments/new`): the form in one glass panel, 18px between fields, its words in sentence case
  ("Model of agent 1", "Choose a model", "Add agent", "Create experiment", "Still needed: a name, a model and an AI
  setup for every agent."). The pre-start estimate (`EstimateLine`, also on the opened Experiment) says "2 games: about
  $1.23. Within the experiment's spending cap … and the global spending cap …".

**Why:** §33.18: three Models make a short list, and cards carry each Model's colour and badge as every other screen
does; the Spending panes reuse the cost tile's meter and Compare's bar rows, so the same numbers look the same
everywhere. Every number that a meter or bar shows stands in text beside it (§9).

**Rejected:** the sortable lineup and spending tables (a table of three rows; Tier was the only sort); the Experiments
list as cards (Home has those; the list sorts).

### 11.30 Final mix's motion, as built (#263)

Rows T7–T11 of the Final mix comparison and research design §33.16 and §33.22. It replaces §11.17's "nothing else
moves"; §11.17's counting of changed numbers and growing bars stays.

**Decision:**

- **The glows lean** toward the side whose Model is thinking, in the Game viewer and in Home's live Game: that glow
  brightens to full strength and drifts 7vw / 16vh toward the middle over 2s, the other dims to 50%; at rest both
  show at 75%. White's side is the blue glow at the top left, Black's the orange one at the bottom right (§33.22).
  While a Move is drawn they already lean toward the side about to think, as Final mix's do, so they do not fall
  back to rest between every two Turns of a replay.
  The glows are two fixed layers behind the shell (`GlowsProvider`, `useGlowLean`), no longer the body's background.
- **Blocks rise in:** a screen's top-level blocks fade in from 18px below over 420ms, 35ms apart and never later
  than 280ms (`rise-in-children`): every page built on `Page`, Home, the Experiment screen and the Game viewer. The
  Experiment overview's tiles and Home's Experiment cards rise in the same way, and the Game viewer's two Agent
  panels once more after the blocks around them (`rise-in`). Opening or closing a tile does not replay it.
- **Lines draw themselves:** an advantage line (Games tile) and the story of the Game (the verdict) are uncovered
  from left to right over 1100ms (`draw-in`).
- **The verdict's Accuracies count up** from 0 over Final mix's 1000ms when shown (0.7s in #254): the counting text is hidden
  from screen readers, which read the final words from the start.
- **Reduced motion stops all of it:** the components leave the motion classes off and the glows at rest, and each
  utility also has a `prefers-reduced-motion` rule.

**Why:** §33.4 gives motion to Final mix; §33.16 and §33.22 keep the accessibility rules in effect where it meets
them.

**Rejected:** a script that animates the page after each navigation, as Final mix's does: the app's screens fill in
as their data arrives, so CSS animations that run when a block mounts show the blocks as they come.

### 11.31 The final check against Final mix, as built (#264)

The last ticket of the follow-up "match Final mix" of spec #207: every screen against Final mix in both themes, and
each row of the comparison (`docs/reviews/2026-12-13-final-mix-diff.md`) marked with the ticket that built it.

**Decision:**

- **How it was checked:** the app ran in Compose with the fake Model, beside the prototype, at 1440×900 and 1366×700.
  Instead of judging screenshots by eye, both pages' panels were measured in the browser (position, size, padding).
  The Experiment overview's tiles, the AI setup form's three panes, Compare's two panes, the scoreboard, the dock and
  the Agent panels match Final mix to the pixel at 1440×900. Every screen was then opened at 1366×700 in the light
  theme: none overflows sideways; the Game viewer and the Experiment fit as the browser tests check.
- **Fixed:** the AI setup form's Tool rows take Final mix's 8px padding with the changed-Tool mark a 3px bar just outside the row
  (they had 12px and a 12px inset); `Page`'s subtitle sits 6px under the title and 16px over the first block; the light
  theme's illegal try is `#d93a3a` (research design §33.23).
- **Words:** the last glossary capitals on screen are in lower case (§33.3): the queue form ("Queue game pairs",
  "First agent"), the closed tiles' titles ("How accuracy varies from game to game", "The agents are about equally
  steady"), the ranking's hints, the Leaderboard's note, the games table's "White's accuracy", the AI setup pages'
  notes and the API's error sentences, where "Harness version" became "AI setup". A sentence in an error has no
  `Term` tooltip; the AI setup pages' titles carry it.
- **Contrast:** every colour pair added after #251 is measured by `tokens.test.ts` from the tokens themselves, on a
  panel over the plain page and over the middle of each glow at full strength: the scoreboard's middle (17.4:1 text,
  8.1:1 muted), the strip's piece (5.7:1), the illegal try (dark 3.8:1, light 3.6:1), the changed-Tool mark (dark 4.9:1,
  light 4.4:1), the busiest tool-use cell and the drawer's current Move (text above 4.5:1). The white Move dot sits in
  a ring of its Model's colour, which carries its contrast in light.
- **Recorded, not changed:** the Game viewer's board is larger than Final mix's (§33.23); on Compare a setup name
  longer than Final mix's short names wraps in the 130px label column.

**Why:** the ticket asks for each difference to be fixed or recorded; measuring both pages turns "looks the same" into
numbers that a reviewer can repeat.

**Rejected:** a pixel-diff of screenshots (the data on the two sides differs, so every screen would differ).

**Open for the owner:** Llama's orange still equals the main button's orange (§11.17); on screen they are told apart by
place (a slab or a dot beside a name, a button at the end of a row); they share the Game viewer and Home but never
sit side by side.
