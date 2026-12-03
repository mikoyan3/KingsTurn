# KingsTurn — domain glossary

The shared language of the project. Code, issues, tests, docs and the thesis use these terms exactly.
When a term is missing or ambiguous, add or sharpen it here in the same PR (see `/domain-modeling`).

> Status: seed glossary written at project setup. Expect it to be reshaped during the planning phase.

## Core terms

| Term | Definition | Avoid |
| --- | --- | --- |
| **Model** | A specific AI model offered by a provider, identified by provider + model id (e.g. `azure-openai:gpt-x`). Has no behaviour on its own. | "AI", "bot" |
| **Provider** | The service that hosts a Model and exposes an API (Microsoft Foundry, OpenAI, Anthropic, …). | "vendor" |
| **Harness** | Everything around a Model that shapes how it plays: system prompt, available tools, reasoning/temperature settings, retry policy, move-input format. A harness is versioned. | "setup", "config" (too vague) |
| **Agent** | A Model *plus* a Harness. The unit that actually plays and the unit that is compared. Two agents may share a model and differ only in harness. | "player" when you mean the configuration |
| **Player** | A participant in a single Game: either an Agent, a chess Engine, or a human. | — |
| **Engine** | A traditional chess engine (e.g. Stockfish) used as an opponent, a referee for evaluation, or a tool. | "AI" |
| **Game** | One chess game between two Players, from the initial position (or a given FEN) to a result. | "match" |
| **Match** | A series of Games between the same two Players (usually alternating colours). | "game" |
| **Tournament** | A structured set of Matches among several Players (round-robin, gauntlet, …). | "competition" |
| **Turn** | One Player's attempt to produce a move in a position, including every model call, tool call and retry it took. A Turn ends in a legal Move or a forfeit. | "step" |
| **Move** | A legal chess move, stored in UCI (canonical) and SAN (display). | — |
| **Illegal move attempt** | A move proposed by an Agent that is not legal in the position. Counted per Turn; drives the retry policy. | "error" |
| **Tool** | A capability exposed to an Agent during a Turn, typically via MCP (e.g. list legal moves, read board). Tool availability is part of the Harness. | — |
| **Evaluation** | An Engine's assessment of a position (centipawns / mate distance). Used to score move quality. | "score" (ambiguous) |
| **Move quality metrics** | Per-move and per-game measures derived from Evaluations: centipawn loss, blunder/mistake/inaccuracy counts, accuracy. | — |
| **Rating** | A strength estimate for an Agent computed from Game results (e.g. Elo / Glicko). | — |
| **Run** | One execution of a Game/Match/Tournament with fixed Agent and Harness versions, so results are reproducible. | — |

## Relationships

- An **Agent** = one **Model** × one **Harness** version.
- A **Game** has exactly two **Players**; a **Player** is an Agent, an Engine or a human.
- A **Game** is a sequence of **Turns**; each Turn yields at most one **Move**.
- Every Turn records its full trace (prompts, responses, tool calls, tokens, latency, cost) — this trace
  is the primary research data of the thesis.
