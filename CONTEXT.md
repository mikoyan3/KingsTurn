# KingsTurn — domain glossary

The shared language of the project. Code, issues, tests, docs and the thesis use these terms exactly.
When a term is missing or ambiguous, add or sharpen it here in the same PR (see `/domain-modeling`).

> Status: reshaped in the product design interview of 2026-12-03 (see `docs/thesis/research-design.md`).

## Core terms

| Term | Definition | Avoid |
| --- | --- | --- |
| **Model** | A specific AI model offered by a provider, identified by provider + model id (e.g. `azure-openai:gpt-x`). Has no behaviour on its own. | "AI", "bot" |
| **Tier** | A group of Models compared against each other: cost-efficient Models of different families that share a reasoning mode. Tier 1 = non-reasoning, Tier 2 = reasoning. | "size class", "level" |
| **Provider** | The service that hosts a Model and exposes an API (Microsoft Foundry, OpenAI, Anthropic, …). | "vendor" |
| **Harness** | Everything around a Model that shapes how it plays: system prompt, Turn message template, Tool set, Tool-call protocol, temperature and reasoning effort, Turn budget. Exists as immutable **Harness versions**. | "setup", "config" (too vague) |
| **Harness version** | One frozen snapshot of a Harness. Never edited once a Game has used it; any change creates a new version. | "edited harness" |
| **Agent** | A Model *plus* a Harness version. The unit that actually plays and the unit that is compared. Two agents may share a model and differ only in harness. | "player" when you mean the configuration |
| **Player** | A participant in a single Game. Currently always an Agent: Games are Agent vs Agent. Engines and humans are not Players for now. | — |
| **Engine** | A traditional chess engine (e.g. Stockfish). Used as the referee that produces Evaluations, not as an opponent. | "AI" |
| **Game** | One chess game between two Players, from a starting position of the Opening suite to a result. Its status is one of `queued`, `running`, `finished`, `aborted` (`GameStatus`); the stored strings never change. | "match" |
| **Game seats** | Who plays whom in a Game: its Experiment, the Agent in each colour, and the starting position (`GameSeats`). The one value a queued, claimed, played or swept Game is set up from. | "setup" (reserved for the Harness), "pairing" (that is a Game pair) |
| **Game lifecycle** | The one application module that moves a Game between its statuses: it claims a queued Game, stores its Turns, closes it for a Game ending, builds its PGN, and sweeps the orphaned Games (#104). The Game runner plays; the Game worker schedules. | "runner" (that is only the play loop), "state machine" |
| **Game ending** | How a Game is closed, and what is stored with the closing (`GameEnding`). **Decided**: by the rules, or by a Forfeit (with its reason); the Game gets a result. **Aborted**: no result, with the Turn under way or the `orphaned` event. A Game's closing is the only write that takes it out of `running`. | "closing reason", "outcome" (the result alone) |
| **Opening suite** | A fixed, published, versioned list of balanced starting positions (the standard initial position is one of them). An Experiment uses one Opening suite. | "opening book" (that is the Knowledge Tool) |
| **Game pair** | Two Games between the same two Agents from the same starting position, with colours swapped. The standard way Games are scheduled. | "rematch" |
| **Turn** | One Player's attempt to produce a move in a position, including every model call, tool call and retry it took. A Turn ends in a legal Move or a forfeit. | "step" |
| **Turn message** | The message that opens a Turn: what the Agent is told about the position before it calls any Tool. Its template is part of the Harness version. | "user prompt", "context" |
| **Note** | A short text an Agent leaves for its own next Turn through the `write_note` Tool. The only memory an Agent has between Turns. | "memory", "scratchpad" |
| **Agent loop** | The procedure that runs one Turn: call the Model, run the Tool it asks for, return the result, and repeat until a Move is submitted or a Turn budget limit is exceeded. | "agent framework", "runner" |
| **Move** | A legal chess move, stored in UCI (canonical) and SAN (display). | — |
| **Illegal move attempt** | A `submit_move` whose move is not legal in the position or cannot be read as SAN or UCI. Counted per Turn. The Agent is told the reason and may try again within its Turn budget. | "error", "malformed tool call" |
| **Illegal move kind** | Why an Illegal move attempt was rejected, stored with it on the tool call when it happens: repeats a move already played, no own piece on the origin square, the piece cannot move there, the path is blocked, it leaves the king in check, ambiguous, or unreadable. "Repeats a move already played" is decided first, from the Game's own move history (the text names a move, by either side, already played in this Game), and wins over every other kind. Exactly one kind per attempt; none for accepted moves. Calls recorded before it was stored have none. The same reason is told to the Agent. | "error type" |
| **Notation mismatch** | A SAN move whose capture (`x`) or check (`+`/`#`) sign contradicts the board, e.g. `Bxf6` onto an empty f6. The move is played as named and the mismatch is recorded on the tool call, as a sign the Agent misread the board. A `#` on a move that is not mate is a mismatch; a `+` on a mating move is not (mate is check). An omitted sign is not a mismatch, UCI has no signs, and a rejected move is not judged. Stored as a nullable boolean on the tool call of an accepted move (`NULL` elsewhere and before it was stored). Not an Illegal move attempt (ADR-0020). | "typo" |
| **Turn budget** | The limits every Turn runs under, set per Harness version: model calls, output tokens per call, Illegal move attempts and Malformed tool calls. Wall-clock time is not limited. | "time control" |
| **Forfeit** | The end of a Turn without a Move because a Turn budget limit was exceeded. A forfeit loses the Game, with its reason recorded. | "resign", "timeout" |
| **Infrastructure event** | A failure of the Provider or of KingsTurn during a Turn (rate limit, 5xx, timeout, rejected request, misconfiguration, an internal error in KingsTurn itself). Stored with the Turn, never charged to the Agent (ADR-0010). Retried failures are events on a successful model call; a failure that persists aborts the Game, and the aborted Turn keeps the failed attempts before the final one as `transient_failure` events, followed by the final event (#98). The kind (`InfrastructureEventKind`) is one of: `provider_unavailable` (the Provider was rate limited, failed or timed out and retries ran out); `request_rejected` (the Provider refused the request itself); `not_configured` (the Model client lacks the configuration it needs); `transient_failure` (a failed attempt that was retried); `internal_error` (a fault in KingsTurn itself, not the Provider); `orphaned` (the Game's worker died or stopped while it ran). The stored strings never change. Each port failure of a model call becomes one of these events in the model-call recording module, which holds the only translation from failure to kind (#103). | "error" (ambiguous with Illegal move attempt) |
| **Queued Game** | A Game that has been requested and recorded (status `queued`) but not started. A background worker claims queued Games oldest first, one at a time, and plays them: `queued` → `running` → `finished` or `aborted`. Its Turns are stored as each ends, so a running Game can already be read. | "pending", "scheduled" |
| **Aborted Game** | A Game ended by an infrastructure event rather than by the rules or a Forfeit (ADR-0016). It has no result and is not counted in Experiment results; its Turns stay stored. A Game whose last stored Turn is a Forfeit is never aborted, even if its worker died before closing it: it is finished as a loss for the forfeiting side (#100). | "drawn", "lost" |
| **Orphaned Game** | A Game stored as `running` whose playing process is gone (killed, or stopped at shutdown). With one worker, every Game `running` when the worker starts is orphaned; the worker closes it. If its last stored Turn is a Forfeit, it is finished as a loss for the forfeiting side with that Forfeit's reason (ADR-0010, #100). Otherwise it is aborted (ADR-0016) with an infrastructure event of kind `orphaned` on the Turn under way. Not provable once several workers exist (#35). | "stale", "stuck" Game |
| **Tool** | A capability exposed to an Agent during a Turn, typically via MCP (e.g. list legal moves, read board). Tool availability is part of the Harness. | — |
| **Tool set** | A named, versioned bundle of Tools (e.g. `bare`, `observe`, `calculate`, optionally `+memory`, `+book`). Each Harness version names exactly one. | "toolbox", "tools config" |
| **Tool-call protocol** | How an Agent asks for a Tool, set per Harness version: `native` (the Provider's built-in function calling) or `text` (a structured block in the Model's reply, parsed by KingsTurn). | "function calling" when you mean the text protocol |
| **Tool call outcome** | How the Turn's Tools classify one tool call, returned across the `ToolServer` port and recorded by the Agent loop. Four variants: a **valid** call (a Tool ran and changed nothing about the Turn, e.g. a Tool that is not `submit_move`); an **Illegal move attempt** (carries its Illegal move kind); a **Malformed tool call** (carries its reason; no Tool ran); an **accepted move** (carries the Move and its Notation mismatch). Each variant carries the result text the Model is told. The Agent loop never reads the Tools' state. | "tool result" (ambiguous with the text), "validity" (the stored field, not the outcome) |
| **Malformed tool call** | Model output that tries to call a Tool but does not match the Tool-call protocol (unparseable, unknown tool, bad arguments, or a call the server refuses). A variant of the Tool call outcome, classified by `run_tool_call` in the Turn's Tools before any Tool runs (#101). Counted separately from Illegal move attempts. | "illegal move", "error" |
| **Evaluation** | An Engine's assessment of a position (centipawns / mate distance). Used to score move quality. | "score" (ambiguous) |
| **Winning chances** | An Evaluation converted to a value from −1 (losing) to +1 (winning) for the side to move. Move quality is measured as the loss in Winning chances a Move causes. | "win probability" (it is not calibrated as one) |
| **Move quality metrics** | Per-move and per-game measures derived from Evaluations: the move classes (Blunder, Mistake, Inaccuracy, Good, Best, Great), Accuracy and average centipawn loss. Definitions are versioned in `docs/thesis/experiments.md`. | "score" |
| **Great move** | A Best move that is also the only move keeping the position: every other legal move loses at least 0.20 Winning chances. A KingsTurn definition, not chess.com's. | "brilliant" |
| **Referee settings** | The exact Engine version and search settings used to produce Evaluations. Stored with every Evaluation. | "engine config" |
| **Price table** | A versioned list of token prices per Model, used to turn recorded token counts into cost. Every recorded cost names the Price table version it used. A Turn is priced with the table it is played with: production passes the current one, tests pass their own (#103). | "pricing config" |
| **Spending cap** | A limit in USD on model-token spend: one per Experiment, set at creation, plus one global cap. Checked before each Game starts. | "budget" (ambiguous with the Turn budget) |
| **Export bundle** | The downloadable record of one Experiment: its full configuration plus every Game, Move, Turn, Tool call and raw model call. The input to all thesis analysis. | "dump", "backup" |
| **Rating** | A strength estimate for an Agent within one Experiment, fitted to all its Games at once (Bradley–Terry) and shown on the Elo scale with a 95% interval. Not comparable across Experiments. | "Elo" when you mean the method |
| **Experiment** | A named group of Games played among a chosen set of Agents, analysed as one unit. All results (W/D/L, Move quality metrics, Rating) are computed per Experiment. Its Agents may use one Harness version or several. | "analysis session", "session", "run", "match", "tournament" |

## Relationships

- An **Agent** = one **Model** × one **Harness** version.
- A **Game** has exactly two **Players**, both Agents.
- An **Experiment** contains many **Games**; every Game belongs to exactly one Experiment.
- An **Experiment** includes one or more **Agents**; those Agents may share a Model (comparing Harness versions)
  or share a Harness version (comparing Models).
- A **Game** is a sequence of **Turns**; each Turn yields at most one **Move**.
- Every Turn records its full trace (prompts, responses, tool calls, tokens, latency, cost) — this trace
  is the primary research data of the thesis.
