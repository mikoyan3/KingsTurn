# Architecture overview

Current-state description of the system, structured after [arc42](https://arc42.org) (trimmed) with
[C4](https://c4model.com) diagrams in Mermaid. Sections marked _TBD_ are filled as features land.
Decisions and their rationale live in [`../adr/`](../adr/); this page describes *what is*, not *why*.

## 1. Goals

KingsTurn lets a researcher configure **Agents** (Model × Harness), make them play **Games**, **Matches**
and **Tournaments**, and compare them on results, move quality, legality, cost and latency.

Quality goals, in priority order:

1. **Reproducibility** — every Run is fully traceable (Agent/Harness versions, prompts, tool calls, seeds).
2. **Extensibility** — adding a Provider, Tool or metric touches one adapter, not the core.
3. **Cost control** — token spend is bounded per Run and visible.
4. **Usability** — results are explorable in the UI without SQL.

## 2. Constraints

- Azure for Students subscription; allowed regions limited by policy (see ADR-0003).
- Languages: Python + TypeScript (ADR-0002). Containers everywhere (local and cloud).

## 3. Context (C4 level 1)

```mermaid
flowchart LR
    researcher([Researcher]) -->|configures runs, explores results| kt[KingsTurn]
    kt -->|prompts + tools| providers[(AI providers<br/>Microsoft Foundry, others)]
    kt -->|evaluates positions| engine[[Chess engine<br/>Stockfish]]
    gh[GitHub] -->|CI/CD| azure[(Azure)]
    azure -.hosts.- kt
```

## 4. Containers (C4 level 2)

```mermaid
flowchart TB
    subgraph Azure["Azure (francecentral)"]
        web[Web<br/>nginx: React SPA + /api proxy<br/>Container App, public]
        api[API<br/>FastAPI<br/>Container App, internal only]
        runner[Run executor<br/>Container Apps Job]
        db[(PostgreSQL<br/>Flexible Server)]
        kv[Key Vault]
        ai[Microsoft Foundry<br/>model deployments]
    end
    browser([Browser]) -->|HTTPS| web
    web -->|/api/* HTTP inside environment| api
    api --> db
    api -->|start Run| runner
    runner --> db
    runner -->|model calls| ai
    runner -->|MCP tools| mcp[KingsTurn MCP server<br/>in-process / sidecar]
    api -.secrets.-> kv
    runner -.secrets.-> kv
```

The browser only ever talks to one origin (the web app); nginx forwards `/api/*` to the API, so there is
no CORS configuration and the API is not exposed to the internet.

Locally the same containers run via `docker compose`: `web` (Vite dev server, proxies `/api`), `api`, `db`,
plus `web-prod` (the exact nginx image deployed to Azure) under the `prod` profile; see
[local development](../guides/local-development.md).

## 5. Building blocks (backend)

```
backend/src/kingsturn/
  domain/        Game, Turn, Move, Agent, Harness, metrics — pure, no I/O       (TBD)
  application/   ports: ModelClient (done); use cases, GameRepository, Referee     (TBD)
  adapters/
    http/        FastAPI routers (currently: health)
    providers/   Foundry ModelClient (one OpenAI-compatible endpoint for all Models)
                 + model-access check command
    mcp/         MCP server exposing chess tools to Agents                      (TBD)
    persistence/ SQLAlchemy engine, ORM base, Alembic migrations (in-package)
    engines/     Stockfish via python-chess UCI                                 (TBD)
```

Dependency rule: `adapters → application → domain`, never the reverse.

## 6. Runtime view

_TBD — first sequence diagram arrives with the "play one Game" slice (Turn loop: prompt → model →
tool calls → move validation → retry/forfeit → persist trace)._

## 7. Deployment view

See [deployment guide](../guides/deployment.md), [Azure portal setup](../guides/azure-portal-setup.md)
and ADR-0003. CI builds images; CD publishes them to GHCR and rolls them out as new revisions of the two
Container Apps.

## 8. Cross-cutting concepts

- **Configuration:** 12-factor; environment variables parsed by `pydantic-settings` (`backend/src/kingsturn/config.py`).
- **Secrets:** `.env` locally, Key Vault + managed identity in Azure.
- **Observability:** structured logs; OpenTelemetry → Application Insights (TBD).
- **Testing:** test-first, at the seams agreed in the spec (#14): mainly the HTTP API through
  `create_app(settings, AppDependencies(...))`, with fakes injected for external services and a real
  PostgreSQL (a throwaway database per test session); pure domain functions where edge cases are many;
  a few Playwright end-to-end tests.
- **Dependencies:** `create_app` takes an `AppDependencies` bundle (database now; model client and
  others later). Production builds it from settings; tests pass their own.

## 9. Risks and technical debt

| Risk | Mitigation |
| --- | --- |
| Token costs during experiments | Per-Run budgets, cost recorded per Turn, cheap models for development. |
| Provider API drift | Provider adapters isolated behind `ModelClient` port; contract tests per adapter. |
| Long Games exceed HTTP timeouts | Runs execute as background jobs, UI polls/streams progress. |
