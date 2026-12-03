# 0008. Every Turn starts a fresh conversation; memory only through a Note tool

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

An Agent could keep one conversation for the whole Game or start fresh each Turn. The choice decides
token cost, whether small-context Models (Phi-4: 16K) can finish a Game, whether Turns can be replayed
alone, and whether Tools have any purpose (if the prompt already contains everything, nothing is left to
look up).

## Decision

- Each Turn is a fresh conversation: system prompt + **Turn message**. Tool calls accumulate within the
  Turn only.
- Memory across Turns exists only through an optional `write_note` Tool. Its **Note** (proposed limit:
  500 characters) is shown in the Agent's next Turn message.
- The Turn message template is part of the Harness version. Default contents: FEN, side to move, move
  number, the opponent's last move (SAN) and, in `text` mode, the tool descriptions. Board diagram,
  legal moves and Game history are available only through Tools.

## Alternatives considered

| Option | Why not |
| --- | --- |
| One conversation per Game | Cost grows quadratically with Game length; Phi-4 overflows its context mid-game; late Turns run on longer contexts than early ones, confounding comparisons. |
| Rich default Turn message (board, legal moves, history) | Makes Tools redundant, so there is no tool use to study. |

## Consequences

- Tokens per Turn are bounded, and any Turn can be replayed from its stored Turn message.
- Agents cannot carry a plan across moves unless they use the Note tool. This is a deliberate experiment
  variable, not an oversight.
