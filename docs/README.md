# KingsTurn documentation

Documentation is written **while** we build, not after. The final thesis and project documentation are
assembled from what accumulates here. Each folder has one job:

| Folder / file | Purpose | Updated when |
| --- | --- | --- |
| [`../CONTEXT.md`](../CONTEXT.md) | Domain glossary — the project's shared language. | A new term appears or a meaning sharpens. |
| [`../CODING_STANDARDS.md`](../CODING_STANDARDS.md) | The rules all code follows and every review cites by ID. `CLAUDE.md` loads it in every Claude Code session. | A rule changes, or an ADR decides against one. |
| [`adr/`](adr/) | Architecture Decision Records: one decision per file, immutable once accepted (supersede, don't edit). | A decision is hard to reverse or would surprise a future reader. |
| [`architecture/`](architecture/) | How the system is built *now* (arc42-lite + C4 diagrams in Mermaid). | Structure, data flow, deployment or quality goals change. |
| [`guides/`](guides/) | How-to guides: local development, deployment, workflow, tooling. | A procedure changes. |
| [`agents/`](agents/) | Configuration read by the Claude Code engineering skills (issue tracker, labels, domain doc layout), the shell and tool gotchas of these machines, and the brief for ticket subagents. | The workflow tooling changes. |
| [`thesis/`](thesis/) | Raw material for the thesis: research design (methodology decisions and their reasoning), product and UI design, the design of the "How it works" page, development journal and experiment log. | Every methodology decision (research design), every ticket (journal) and every experiment-relevant change. |
| [`reviews/`](reviews/) | Audits of the code and the design, each as it stood on its date. | An audit is made. Its findings become issues. |
| [`../CHANGELOG.md`](../CHANGELOG.md) | User-visible and architectural changes, newest first (Keep a Changelog format, one `[Unreleased]` list). | Every PR with such a change. |
| API reference | Generated from FastAPI + docstrings at `/docs` and `/openapi.json` on the running API. | Automatically. |

## Writing conventions

- Markdown only; diagrams as Mermaid code blocks so they are diffable and render on GitHub.
- Write for a reader who was not in the room: state the *why*, link the issue/PR/ADR that holds the detail.
- Use `CONTEXT.md` vocabulary. Dates as ISO `YYYY-MM-DD`.
- Guides the owner follows by hand give **PowerShell** commands (the owner's shell), and say when a
  step needs its own terminal because the previous one keeps running (a server, `docker compose up`).
- Prefer updating an existing page over creating a new one; delete stale content rather than leaving it.
- Documentation is part of the Definition of Done (see [`../CLAUDE.md`](../CLAUDE.md)). CI enforces it.

## Start here

1. [Architecture overview](architecture/README.md)
2. [Local development](guides/local-development.md), and
   [setting up another machine](guides/new-machine-setup.md) (tools, Claude Code plugins, sign-ins)
3. [Development workflow](guides/development-workflow.md) — how work flows from idea → issue graph → PR → deploy
4. [Skills & plugins guide](guides/skills-and-plugins.md) — which Claude Code skill to use when
5. [Deployment](guides/deployment.md) and the [Azure portal setup guide](guides/azure-portal-setup.md)
   (Azure resources are created by hand in the portal)
6. [First real Game](guides/first-real-game.md) — play gpt-4.1-mini self-play against Foundry and read its cost per Turn (#69)
