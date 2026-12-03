# 0001. Record architecture decisions as ADRs

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

KingsTurn is a long-running thesis project whose requirements are discovered during development. The
final thesis must explain *why* the system looks the way it does, and AI coding agents working on the
repo need the same context to avoid re-litigating settled choices.

## Decision

Record every significant decision as a Markdown ADR in `docs/adr/`, numbered sequentially, using
`0000-template.md`. Accepted ADRs are not edited; a changed decision gets a new ADR that supersedes the old.
Agents must flag work that contradicts an accepted ADR instead of silently overriding it.

## Consequences

- The thesis gets a ready-made "design decisions" chapter source.
- Small overhead per decision; keep ADRs short (one screen).
