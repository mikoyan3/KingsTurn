# 0005. Treat documentation as code, enforced in CI

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

The project ends in an extensive written thesis and project documentation. Reconstructing reasoning
months later is unreliable, especially when much of the code is written by AI agents. Documentation
must therefore be produced continuously, in the repo, reviewed with the code.

## Decision

- All docs are Markdown in the repo (`docs/`, `CONTEXT.md`, `CHANGELOG.md`), with Mermaid diagrams.
- Structure: glossary (`CONTEXT.md`), decisions (`docs/adr/`), current-state architecture
  (`docs/architecture/`, arc42-lite + C4), how-to guides (`docs/guides/`), thesis raw material
  (`docs/thesis/journal.md`, `docs/thesis/experiments.md`), changelog, generated OpenAPI reference.
- Documentation updates are part of the Definition of Done (see `CLAUDE.md`) and the PR template.
- CI **docs gate**: a PR touching `backend/src`, `frontend/src` or `infra/` must also touch docs,
  `CONTEXT.md` or `CHANGELOG.md`, or carry the `docs:not-needed` label (an explicit, reviewable opt-out).

## Consequences

- Slightly larger PRs; in exchange the thesis chapters (architecture, decisions, methodology,
  experiment log, development process) accumulate as a by-product of the work.
- The gate checks presence, not quality; quality is checked in review (`/code-review`).
