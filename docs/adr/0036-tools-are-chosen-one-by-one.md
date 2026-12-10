# 0036. Choose a Harness version's Tools one by one

- **Status:** Accepted, not built yet
- **Date:** 2026-12-10
- **Amends:** [ADR-0009](0009-tools-never-expose-engine-judgement.md): a Harness version no longer has to name
  one fixed Tool set. The giveaway rule is unchanged.

## Context

ADR-0009 bundles Tools into fixed sets that form a ladder, so each step changes one known thing. The owner wants
to see every Tool and to study single ones. With fixed sets, `try_move` and `get_square_info` only come together,
so their effects cannot be separated.

## Decision

- A Harness version's Tools are picked from the list of every implemented Tool. `submit_move` is always included.
- The fixed Tool sets stay as presets.
- When a version changes more than one thing from the version it was made from, the form warns and still allows it.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Fixed Tool sets only (ADR-0009) | The effect of a single Tool cannot be measured. |
| Block a version that changes several things | A first version, or a deliberate new direction, changes several things for good reasons. |

## Consequences

- A clean comparison now depends on the researcher changing one thing at a time; the warning is a reminder.
- Existing Harness versions keep their Tool set and their meaning.
- How a free choice is named, stored and versioned is decided when it is built. The exact Tool descriptions and
  result texts must stay traceable, as they are for Tool set versions.
