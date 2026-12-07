# 0023. The Referee is Debian's pinned Stockfish, run after the Game in the API process

- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue / PR:** #125 (from #21)

## Context

Research design §11 asks for a pinned Stockfish that evaluates every finished Game deterministically
(one thread, a fixed node count, a fixed hash, MultiPV 2), and for re-evaluation with other settings
without replaying the Game. Three things had to be chosen: where the binary comes from, how a
search is made repeatable, and where evaluation runs.

## Decision

- **Binary:** the Debian bookworm package `stockfish=15.1-4`, installed with apt in the dev and
  runtime images (`STOCKFISH_VERSION` build argument). apt verifies it with Debian's signatures; no
  binary is downloaded from elsewhere. The Engine reports itself as `Stockfish 15.1`, and that name is
  stored with every Evaluation set.
- **Repeatable searches:** one Engine process, searches one at a time, and `ucinewgame` (a cleared
  hash) before every position. A position's result then depends only on the position, its move
  history (sent so the Engine sees repetitions) and the Referee settings, not on the order or what was
  searched before. Positions where the Game is over are not searched: checkmate is mate 0 for the side
  to move; stalemate, insufficient material and a claimable draw (where KingsTurn ends the Game) are 0
  centipawns.
- **Where it runs:** in the API process. The Game worker evaluates each finished Game with Referee
  settings v1 before it claims the next Game; `POST /api/games/{id}/evaluations` adds a set with other
  nodes and hash during the request. Every set is a new row; none is ever updated.

## Alternatives considered

- **The newest official release binary from GitHub** (Stockfish 17.x): stronger, but a download from
  outside the package manager, which would need its own checksum pinning and CPU-specific builds.
  Version 15.1 (2022) is far stronger than any Model in the lineup, which is all a Referee needs here.
- **Keeping the hash across a Game's positions:** faster, but the result of a position would depend on
  the positions searched before it, so re-evaluating one Game, or evaluating in another order, could
  give different numbers.
- **A separate evaluation worker or queue:** cleaner under load, but one worker plays one Game at a
  time anyway (ADR-0019). It can be split out with the worker (#35).

## Consequences

- A Game takes about 2 s per position at 1,000,000 nodes (measured in the dev container), so a
  60-ply Game delays the next Game by about two minutes, and a synchronous `POST` at v1 settings can
  take minutes.
- CI installs the runner's Ubuntu `stockfish` package, which is a different version. The real-Engine
  tests check repeatability and behaviour, not exact scores, so they pass on either. Exact scores in
  the thesis come only from the image's pinned version.
- Changing the version is a new image build and a new entry in `docs/thesis/experiments.md`. Earlier
  sets keep the Engine name they were made with.
