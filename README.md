# KingsTurn

**AI model performance analysis through chess.** KingsTurn makes AI models play chess under controlled
harnesses (system prompts, MCP tools, reasoning settings), records every decision they make, and
compares them on results, move quality, legality, cost and latency.

Bachelor's thesis project — work in progress.

## Quick start

```powershell
powershell -ExecutionPolicy Bypass -File scripts\bootstrap-dev.ps1   # once: tools + sign-ins
docker compose up --build                                            # web :5173 · api :8000
```

## Stack

Python 3.13 (FastAPI, python-chess, MCP) · React 19 + TypeScript (Vite) · PostgreSQL ·
Docker · GitHub Actions · Azure Container Apps / PostgreSQL Flexible Server / Microsoft Foundry.

## Documentation

Everything lives in [`docs/`](docs/README.md):

- [Architecture](docs/architecture/README.md) and [decisions (ADRs)](docs/adr/)
- [Domain glossary](CONTEXT.md)
- [Local development](docs/guides/local-development.md) · [Development workflow](docs/guides/development-workflow.md) · [Deployment](docs/guides/deployment.md)
- [Claude Code skills guide](docs/guides/skills-and-plugins.md)
- [Changelog](CHANGELOG.md)
