# 0036. Choose a Harness version's Tools one by one

- **Status:** Accepted
- **Date:** 2026-12-10
- **Issue / PR:** #220, #221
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
- The exact Tool descriptions and result texts must stay traceable, as they are for Tool set versions.

## As built (2026-12-12, #220)

- **Stored:** a version has its Tools as a list (`harness_versions.tools`), in the Tool server's fixed order
  whatever order the request had. The list is what a Game offers.
- **Named:** a list equal to a preset is stored with that preset's name in `tool_set`, any other with `custom`. The
  name is stored, not computed, so a preset added later never renames an old version.
- **Refused:** a choice without `submit_move`, with an unknown Tool, or with a Tool listed twice.
- **Versioned:** a Tool's description and result texts have the same version in every choice. The presets are
  pinned byte for byte against a capture of the old Tool sets (`backend/tests/test_tool_presets.py`).
- **Migration `0016`** fills the list of every stored version from its Tool set (ADR-0018). `tools` is nullable,
  because the previous release adds versions without it during a rollout; such a row is read with the Tools of its
  Tool set. That release cannot play a `custom` version, so a Game of one claimed by it would be aborted. Queue
  the first Games of a custom choice after the rollout is over.
- **Warned (#221):** the form compares the draft with its source and counts each Tool, each text and each setting as
  one change; the name and the Change note do not count. The warning is not stored: the comparison of the two versions
  shows the same differences later.
