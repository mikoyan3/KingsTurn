# 0002. Python backend, React + TypeScript frontend, hexagonal modular monolith

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Allowed languages: Python, React (JS/TS), C#, Java. The core of the system is (a) chess rules and
engine integration, (b) calling many AI providers with tools via the Model Context Protocol (MCP),
(c) collecting and analysing experiment data. One developer, assisted by AI agents. The machine has
Node 22 and Java 17; .NET is at an outdated 5.0 SDK.

## Decision

**Backend: Python 3.13**

- FastAPI + Pydantic v2 (typed HTTP API, generated OpenAPI docs).
- `python-chess` for rules, PGN/FEN, and UCI engine (Stockfish) control.
- Official `mcp` Python SDK for MCP servers/clients; provider SDKs (Azure AI / OpenAI, Anthropic, …)
  behind our own ports so experiments never depend on one vendor's types.
- SQLAlchemy 2 + Alembic for persistence; pandas/numpy available for analysis.
- Tooling: `uv` (deps, lockfile, Python versions), `ruff` (lint + format), `mypy --strict`, `pytest`.

**Frontend: React 19 + TypeScript (Vite)**

- TanStack Query for server state; a chessboard component for game replay; charts for comparisons.
- Visual design system decided with the `ui-ux-pro-max` / `frontend-design` skills in the UI phase.
- Tooling: ESLint (typescript-eslint), Vitest + Testing Library, Playwright for end-to-end tests.

**Architecture style: modular monolith, hexagonal inside**

```
backend/src/kingsturn/
  domain/        pure chess + experiment concepts (Game, Turn, Agent, Harness…) — no I/O, no SDKs
  application/   use cases + ports (interfaces) e.g. ModelClient, GameRepository, EngineEvaluator
  adapters/      implementations: providers, MCP, database, Stockfish, HTTP API
```

Deployed as one API image plus a worker/job image built from the same code base.

## Alternatives considered

| Option | Why not |
| --- | --- |
| C#/.NET backend | Good Azure story, but the chess (python-chess) and AI/MCP/agent ecosystems are strongest in Python; data analysis for the thesis is Python-native. |
| Java/Spring | Same ecosystem gap; heavier for a solo project. |
| Two backend languages (e.g. C# API + Python engine) | Doubles tooling, CI and Docker work for no research benefit. |
| Next.js instead of Vite SPA | Server rendering is not needed; a static SPA is cheaper to host (Static Web Apps free tier). |
| Microservices | Premature; boundaries are not yet known. Hexagonal modules keep the option open. |

## Consequences

- Two languages in the repo: Python and TypeScript. Each has its own lint/type/test pipeline in CI.
- The port/adapter split makes it cheap to add a new Provider or Tool — the main axis of experimentation.
- Python is not installed on the host; it is managed by `uv` or used inside Docker.
