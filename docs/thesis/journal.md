# Development journal

Raw material for the thesis. One dated entry per ticket or working session, newest first.
Capture **reasoning**: what we tried, what surprised us, what we decided and why, what is still open.
Link issues/PRs/ADRs instead of repeating them.

Entry template:

```markdown
## YYYY-MM-DD — <short title> (#issue, PR #)

**Built:** …
**Why this way:** …
**Surprises / problems:** …
**AI-assisted development notes:** which skills/agents were used, what worked, what needed correction.
**Open questions:** …
```

---

## 2026-12-03 — Azure plan revised; portal setup guide

**Built:** Step-by-step Azure portal guide; frontend production image now proxies `/api`; CD deploys two
Container Apps; Compose `prod` profile + CI smoke test for the production frontend.

**Why this way:** The owner wants to create Azure resources by hand to learn the platform, so the guide
replaces Bicep/azd for now. Checking region availability before writing the guide showed that Azure
Static Web Apps is offered only in regions the student subscription's policy forbids — the original
plan would have failed at creation time. Serving the SPA from an nginx Container App that also proxies
the API turned out simpler overall: one origin (no CORS), the API gets internal-only ingress, and the
frontend stays "Docker everywhere".

**Surprises / problems:** Policy restrictions interact with service region catalogues — always check
`az provider show -n <namespace>` locations against allowed regions before choosing a service.

**AI-assisted development notes:** Portal steps were cross-checked against current Microsoft Learn
docs (Microsoft Learn MCP) because the Azure portal UI changes frequently. Working rules added to
`CLAUDE.md`: no AI attribution in history; Claude reviews and merges green PRs; Azure is hands-on.

**Open questions:** Which models to deploy in Foundry (planning phase); whether student subscription
quotas suffice for experiment Runs.

## 2026-12-03 — Project foundation

**Built:** Repository foundation: documentation system, ADRs 0001–0005, Claude Code configuration for
the engineering skills (GitHub issue tracker, triage labels, domain docs), walking skeleton
(FastAPI health endpoint ← React SPA, Postgres) in Docker Compose, CI (lint, types, tests, image
builds, docs gate), CD to GHCR, GitHub issue/PR templates and task-graph scripts.

**Why this way:** Requirements will be discovered during development, so the foundation optimises
for cheap change (hexagonal backend, small vertical tickets) and for traceability (ADRs, journal,
issue graph) — the thesis needs both the system and the story of how it was built.

**Surprises / problems:** The Azure for Students subscription restricts regions to five EU regions →
`francecentral` chosen. The host machine had no Python, `gh` or `winget`; all builds run in Docker and a
bootstrap script installs the remaining CLIs.

**AI-assisted development notes:** Setup performed by Claude Code (Opus). Skills consulted:
`docker-project-foundations`; Matt Pocock's `setup-matt-pocock-skills` conventions for the issue tracker.

**Open questions:** Final Azure topology needs approval (ADR-0003 is *Proposed*). Product scope is
defined in the planning phase (`/grill-me` → `/to-spec` → `/to-tickets`).
