# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Layout: single-context

```
/
├── CONTEXT.md          ← domain glossary
├── docs/adr/           ← architecture decision records
└── backend/, frontend/, analysis/
```

## Before exploring, read these

- **`CONTEXT.md`** at the repo root. It is the file the skills call `GLOSSARY.md`: read it, and add new
  terms to it, wherever a skill names `GLOSSARY.md`.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in.
- **`docs/architecture/README.md`** for the current structure.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test
name), use the term as defined in `CONTEXT.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language
the project doesn't use (reconsider) or there's a real gap (add it to `CONTEXT.md` in the same PR,
or note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0003 (Azure serverless hosting), but worth reopening because…_
