# 0014. Frontend stack: shadcn/ui, react-chessboard, Recharts, TanStack

- **Status:** Accepted
- **Date:** 2026-12-03
- **Extends:** [ADR-0002](0002-technology-stack.md) (React 19 + TypeScript, TanStack Query)

## Context

The UI is data-heavy (leaderboards, Turn traces, charts) and has a chessboard. It will be built mostly by
AI agents over a long project. The thesis repository should avoid copyleft licences.

## Decision

- **Components:** shadcn/ui on Radix primitives with Tailwind CSS. Component code is generated into the
  repo and owned by us.
- **Tables:** TanStack Table (shadcn data-table pattern). **Server state:** TanStack Query.
- **Charts:** Recharts through shadcn's chart components. Heatmaps and matrices are coloured tables.
- **Chessboard:** react-chessboard (MIT).
- Conventions for agents live in the project skill `.claude/skills/kingsturn-ui/SKILL.md`. The shadcn
  MCP server is registered for the project when shadcn is first installed.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Mantine | Fast for data screens, but its own styling system and less control over components. |
| MUI | Material look, heavy; the best data-grid features are paid. |
| Ant Design | Heavy and strongly opinionated look. |
| chessground (Lichess board) | GPL-3.0 would force a copyleft licence on the project. |
| ECharts / Nivo | More chart types than needed; Recharts covers every planned view. |

## Consequences

- We maintain the generated component code. In return, we can read and change all of it.
- New charts must fit Recharts or be expressed as tables.

## Amendment (2026-12-13): static board thumbnails

A **thumbnail** of a position (a small, non-interactive picture, such as the 52px final positions in the closed Games
tile) is an SVG drawn from the FEN by our own code, not a react-chessboard instance. react-chessboard stays the only
*board*: anything that moves pieces, draws Move marks or takes input. Reason: the overview must not download the board
library (product design §11.9), and a picture needs none of it. See research design §33.17. As built in #253:
`BoardThumbnail` (`features/experiments/components/`), with the FEN read by `shared/lib/positionPieces.ts` (moved there in #300, for the How it works plates).
