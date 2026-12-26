# What was applied to KingsTurn on the second machine

**Date:** 2026-12-24. **Written by** Claude Code (Opus 5.6) on the owner's second machine, **for** a Claude Code session on
the owner's first machine.

**What this file is.** On 2026-12-23 the first machine changed how Claude Code works in this project (#317) and left a report
and three jobs for the second machine: an audit of its setup, better coding standards, and a review of the whole codebase.
They are done. This file replaces that report. It says what the first machine now gets and what has to be done there by hand.

**How to use it.**

- Part 1 arrives through git. Pull, check that it is there, and don't build it again.
- Part 2 holds the owner's decisions. Follow them. To change one, ask first.
- Part 3 is what git can't carry. Do it on this machine.
- Everything here was true on the second machine on that date. Check it here before you rely on it.

## Part 1: what arrives through git

| What changed | Where |
| --- | --- |
| **New coding standards** (#321). Rules an agent can follow and a reviewer can check on a line. A table says the one way to do each common thing. `[tool]` marks what a tool checks. The rule numbers stayed. | `CODING_STANDARDS.md`, research design §36 |
| **More rules are checked by tools** (#323, #324): more of Ruff and mypy, more of ESLint, and knip, which finds unused exports. | `backend/pyproject.toml`, `scripts/ruff.toml`, `frontend/eslint.config.js`, `scripts/check.sh` |
| **The whole codebase follows them** (#322): 529 files read, about 900 problems fixed. What was left has a reason. | `docs/reviews/2026-12-24-codebase-review.md` |
| **superpowers and design stay off also when they come from the claude.ai account** (#319). They are listed a second time, as `@synced`. | `.claude/settings.json`, `docs/guides/new-machine-setup.md` §5 |
| **Three changes to the setup** (#388, 2026-12-26): frontend work starts with the `kingsturn-ui` skill (rule 13), the warning about edits by script is gone, and the account's plugins vercel, csharp-lsp and jdtls-lsp are off here. | `CLAUDE.md`, `.claude/settings.json`, research design §35 |
| **Bugs fixed on the way:** #344, #348, #349, #350, #354, #368, #370, #374, #376. The ones that matter for research data: nonsense from a Model counts as a Malformed tool call and no longer aborts the Game (#350), a long name from a Provider no longer loses the Turn (#354), and a decided Forfeit stands (#370). | `CHANGELOG.md`, `docs/thesis/experiments.md` |
| **A new migration, 0018** (#354): three columns take text of any length. | `backend/src/kingsturn/adapters/persistence/migrations/` |
| **Three ADRs have amendments:** the Game worker gives its lock back when the app closes (0015), a Forfeit stands when closing the Tool session fails (0016), and widening a column takes one release (0018). | `docs/adr/` |
| **Helpers have moved.** In the frontend, look in `src/shared/lib/` and `src/test/` before you write one. | `docs/architecture/README.md` |

## Part 2: the owner's decisions

The first nine are from 2026-12-23. The tenth came with the jobs for the second machine, the eleventh is from 2026-12-26.

1. Claude merges when every check is green, without asking, except when a ticket changes how a screen looks.
2. Both reviews (`mattpocock-skills:code-review` and `/code-review high`), one round of fixes, one full check, then the
   push. Benchmarks and comparisons of old and new only when a ticket asks for them.
3. superpowers and design stay off. azure, docker-skills, ui-ux-pro-max and grill stay on.
4. A fresh agent criticises a new screen, or a new piece of the "How it works" scene, before the owner sees it.
5. Other work that is noticed is listed in the final answer, not done.
6. Effort `high` for grilling, specs and the weekly architecture review, `medium` for `/implement`. A 1M context window
   for Opus 5.6.
7. It is a bachelor's thesis. No machine without `winget` is in use.
8. SEC-1 describes the sign-in that exists, instead of asking every endpoint to check it.
9. "Please make sure the model uses coding standards!!!" This one matters most to the owner.
10. Claude may change `CODING_STANDARDS.md`. It stays under 200 lines, the rule numbers stay, and every rule can be checked.
11. The `kingsturn-ui` skill is required for all frontend work, the warning about edits by script goes, and vercel, csharp-lsp
    and jdtls-lsp are off for this project.

## Part 3: to do on this machine

Do these in order. Say what you found at each step, also when nothing was needed.

1. **Get the changes.** Look at `git status` first. If there is unfinished work here, stop and ask.

   ```powershell
   git switch main; git pull
   ```

2. **Install the packages from the lock file.** knip and new ESLint plugins came with #324, and the pre-commit hook needs them.

   ```powershell
   cd frontend; npm ci
   ```

   The backend's packages follow by themselves with the next `uv run`.

3. **Bring the local database to migration 0018,** in the repository root. This also builds the images again.

   ```powershell
   docker compose up --build
   ```

4. **Check the hook.** It must print `.githooks`:

   ```powershell
   git config core.hooksPath
   ```

5. **Check that the standards load and the plugins stay off.** This needs a new session. In a terminal, in the repository
   root:

   ```powershell
   claude -p "/context all"
   ```

   "Memory Files" must list both `CLAUDE.md` and `CODING_STANDARDS.md`, and no skill may start with `superpowers:`,
   `design:` or `vercel:`. The desktop app is worth its own look: open a new session there, type `/` and search for `superpowers`.

6. **Check your sign-in in the terminal.** On the second machine the CLI's sign-in ends around the turn of the year. The date
   here may be another one. If `claude` asks for it:

   ```powershell
   claude auth login
   ```

7. **Look for leftovers.** Show the owner what is here before you remove anything.

   ```powershell
   git worktree list
   ```

## Done once, for both machines

- The issues #381 (what the review left because it changes a screen) and #382 (this hand-over) are on GitHub.
- Older sessions keep the old instructions, and so do their subagents. Start a new one for the next ticket.

## Left alone, on purpose

- **Doubled connections.** Azure is connected twice on both machines: once by the plugin and once by a desktop app
  extension. The extensions also serve the owner's other chats, so switching them off is the owner's choice (desktop app,
  Settings, Extensions).
- **`CONTEXT.md` keeps its name,** although the Matt Pocock skills look for `GLOSSARY.md`. Rule 6 says they are the same.
- **The prompts and Harness versions that KingsTurn sends to Models.** They are experiment data.
- **Six warnings of `npm audit`,** three of them critical. They are in the tool that generates the API types, on the developer's
  machine only. The app that ships has none.

## What is not proven yet

- **Whether the standards lead to fewer broken rules.** Fourteen ticket sessions on the second machine, all on Opus 5.5, never
  had the standards in their instructions. Eight of them had a standards review, and each of those found at least one MUST rule
  broken. No new feature has been built since the standards load. Each journal entry notes the number, so the next tickets
  will show it.
- **Whether stored Games were hit by #350, #354 or #370** before the fixes. An aborted Game with an `internal_error` event would
  show it.
- **The deploy scripts** were read, and not run against Azure. The setup script was not run on a new machine.
- **A new session in the desktop app** was not opened to see whether superpowers and design are gone there too.
