# What was applied to KingsTurn on the first machine

**Date:** 2026-12-23. **Written by** Claude Code (Opus 5.6) on the owner's first machine, **for** a Claude Code session on
the owner's second machine.

**What this file is.** On the first machine, a session checked everything Claude Code reads in this project against
Anthropic's guide for Opus 5.6 (https://claude.dev/blog/getting-the-most-out-of-opus-5-6/). It showed the owner a
proposal, got answers to nine questions, and applied the changes. This file says what was applied, so that the second
machine ends up in the same state and nobody does the same work twice.

**How to use it.**

- Part 1 arrives through git. Pull, check that it is there, and don't build it again.
- Part 2 holds the owner's decisions. Follow them. To change one, ask first.
- Part 3 is what git can't carry. Do it on this machine.
- Everything here was true on the first machine on that date. Check it here before you rely on it.

## Part 1: what arrives through git

Issue #317 and the pull request that closes it, which also brought this file. The reasoning is in
`docs/thesis/research-design.md` §35 and in the journal entry of 2026-12-23.

| What changed | Where |
| --- | --- |
| **The coding standards load in every session.** `CLAUDE.md` ends with the import `@CODING_STANDARDS.md`. Rule 12, the Definition of Done, the pull request template and the subagent brief ask for them. | `CLAUDE.md`, `.github/pull_request_template.md`, `docs/agents/subagent-brief.md` |
| **The standards fit the project.** SEC-1 describes the real sign-in (ADR-0013), PY-9 and PY-10 use anyio (ADR-0015), R-11 describes how the forms validate, ARCH-7 leaves the words on screen to the UI skill. Rules for tools the project doesn't have are gone, and R-13 is retired. The checklist is for the author too, and asks about the rules broken most often. | `CODING_STANDARDS.md` |
| **One order of checks:** the author's checklist, both reviews, one round of fixes, one full check, then the push. A change to secrets, sign-in, input handling or infrastructure also gets `/security-review`. | `CLAUDE.md`, "How much to check" |
| **One merge rule:** Claude merges on green. A ticket that changes how a screen looks waits for the owner, with screenshots. | `CLAUDE.md` rule 9, workflow guide |
| **Two plugins are off** for this project: superpowers and design. | `.claude/settings.json` |
| **The UI skill** has one section for words on screen, asks for a look at each changed screen before the owner sees it (two rounds at most), and says that Final mix wins on look and words (research design §33). | `.claude/skills/kingsturn-ui/SKILL.md` |
| **Agent notes agree with each other and with the skills:** how to read an issue, the labels of a split spec, `GLOSSARY.md` means `CONTEXT.md`, when to run `npm ci`, which browser the browser tests need, and how a subagent and its leading session share the work. | `docs/agents/` |
| **Guides follow the real workflow:** the five skills the owner runs, the weekly architecture review, effort per kind of work. Milestones and releases, which nobody ever used, are gone. | `docs/guides/` |
| **Two ADRs have amendments,** because the project had moved on: forms validate before sending (0030), a phase is a spec and not a milestone (0004). | `docs/adr/` |
| **Facts:** a bachelor's thesis, machines with `winget`, no games against engines, no `infra/` folder. | `CLAUDE.md`, guides |
| The audit report of 2026-12-04 moved out of the repository root. | `docs/reviews/2026-12-04-grill-report.md` |

## Part 2: the owner's decisions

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

## Part 3: to do on this machine

Do these in order. Say what you found at each step, also when nothing was needed.

1. **Get the changes.** Look at `git status` first. If there is unfinished work here, stop and ask.

   ```powershell
   git switch main; git pull
   ```

2. **Install the packages from the lock file.** On the first machine three.js was missing, and the first commit failed at
   the lint step.

   ```powershell
   cd frontend; npm ci
   ```

3. **Install the browser for the browser tests,** also in `frontend/`. It is a download of about 440 MB.

   ```powershell
   npx playwright install chromium
   ```

   Check, still in `frontend/`. It must print `true`:

   ```powershell
   node -e "console.log(require('fs').existsSync(require('playwright-core').chromium.executablePath()))"
   ```

4. **Turn on the pre-commit hook,** in the repository root. It was off on the first machine.

   ```powershell
   git config core.hooksPath .githooks
   ```

5. **Update Claude Code.** Opus 5.6 needs 2.1.354 or newer. The first machine's terminal had 2.1.337 and now has 2.1.357.
   The desktop app has its own copy, so update that too.

   ```powershell
   claude update
   ```

6. **Set the 1M window for Opus 5.6.** The owner types this in a session that runs on Opus 5.6. It is saved per model.

   ```text
   /autocompact 1000000
   ```

7. **Prove that the standards load.** A session that was already open keeps the old instructions, and so do its
   subagents, so this needs a new session. In a terminal, in the repository root:

   ```powershell
   claude -p "/context all"
   ```

   "Memory Files" must list both `CLAUDE.md` and `CODING_STANDARDS.md`, and no skill may start with `superpowers:` or
   `design:`.

8. **Look for leftovers.** `git worktree list` showed one old worktree on the first machine. It had no changes and its
   commit was already in `main`, so it was removed. Show the owner what is here before you remove anything.

## Done once, for both machines

- The parent issue #291 has the `task-graph` label, so its description shows a live graph.
- `main` on GitHub has everything from part 1.

## Left alone, on purpose

- **Doubled connections.** On the first machine, Azure and shadcn are each connected twice: once by the project and once
  by a desktop app extension. The extensions also serve the owner's other chats, so switching them off is the owner's
  choice (desktop app, Settings, Extensions).
- **`CONTEXT.md` keeps its name,** although the Matt Pocock skills look for `GLOSSARY.md`. Rule 6 says they are the same.
- **The prompts and Harness versions that KingsTurn sends to Models.** They are experiment data.

## What is not proven yet

- The times behind the new order of checks come from two tickets (#292 and #293), both built on Opus 5.5.
- `/context all` shows that the standards are loaded. Whether that leads to fewer broken rules is still open. The number
  to compare with: in #293, built without them, the standards review found three MUST rules broken in six places. Each
  journal entry now notes this number.
- The deployment and Azure guides, the long thesis documents and most of the architecture overview were only skimmed.
- The code itself was not reviewed. That is Job 3 in `PROMPT.md`.
