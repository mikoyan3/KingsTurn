# Prompt for the other machine

**How to use it.** On the other machine, run `git pull` on `main`, open a **new** Claude Code session in the KingsTurn
folder with **Opus 5.6** at **high** effort, and paste everything below the line.

---

I am giving you three jobs in KingsTurn. Do them in this order: the audit, then the coding standards, then the code
review. The review comes last so that it uses the final standards.

**`APPLIED.md`**, in the repository root, is a report from my first machine. Read it first. A Claude session there
audited the instructions Claude Code reads in this project, and I approved the changes. The report says what was changed
and why, what you already have through git, and what still has to be done on this machine. It describes the other
machine, so check each fact here before you rely on it. The decisions in it are mine. Don't undo one without asking me.

**Before anything else:**

1. Without opening the file, quote rule PY-10 of `CODING_STANDARDS.md` from your context. If you can't, the standards
   did not load: stop, find out why and fix that first. Everything else depends on it.
2. Do the steps in `APPLIED.md`, part 3, and tell me the result of each.

## Job 1: the same audit, on this machine

Read this guide thoroughly: https://claude.dev/blog/getting-the-most-out-of-opus-5-6/

Then check everything that steers you here against it: `CLAUDE.md`, `CODING_STANDARDS.md`, `CONTEXT.md`, `docs/agents/`,
`docs/guides/`, the ADRs, the project skill, the hooks, the project settings, and the skills I use most (Matt Pocock's
`grill-with-docs`, `to-spec`, `to-tickets`, `implement` and, about once a week, `improve-codebase-architecture`). Look
for instructions that are outdated, redundant, wrong or in conflict with each other.

The repository part was done on the first machine, so spend most of your time on what that session could not see:

- **This machine's own setup:** user settings, a user-level `CLAUDE.md`, user skills, plugins, MCP servers, desktop
  extensions and Claude's memory folder. Find what contradicts or doubles the project's setup.
- **The Claude Code sessions saved here.** Use them as evidence of how I really work: where time was lost, what each
  review found, which skills and plugins were used, which instruction was ignored. The first machine had only two ticket
  sessions, both on Opus 5.5.
- **Whether the new rules work,** if any ticket has been built since they were merged.

For each finding give the place, the quote, why it is wrong and how sure you are. Measure every number again before you
write it down; two claims in the first audit were wrong until that was done.

Fix without asking: wrong facts, dead references, and conflicts where the repository shows which side is right. Show me
first, with the reason: anything that changes how we work together, loosens a rule or removes a check. Go on with the
next job while you wait for my answer, unless the answer would change it.

## Job 2: improve `CODING_STANDARDS.md`

You are free to change this file. I want it to follow modern principles of clean code and clean architecture, and to
lead to code that models work well with: code an agent can find, understand and change safely with little context. Think
of names that can be searched for, one way to do each thing, types that say what is allowed, small interfaces, tests
that name the behaviour, and errors that say what to do next. Take this as the direction, not as a list to copy.

Check it against current official documentation (React, TypeScript, typescript-eslint, FastAPI, Pydantic, Ruff, anyio)
instead of your memory, and against the code and the ADRs. Limits:

- **It loads in every session** and has 176 lines now. Keep it under 200. A new rule has to earn its place, and a rule
  that changes nothing should go.
- **Keep the rule IDs.** Code, ADRs and reports cite them. Give new rules new numbers, and mark a dropped one "Retired".
- **Every rule can be checked:** a reviewer can point at a line and say whether it breaks the rule.
- **Prefer a lint rule to a sentence.** Where ESLint, typescript-eslint, Ruff or mypy can enforce a rule, let it, and tag
  the rule `[tool]`. If the code breaks the new lint rule in many places, turn it on in the Job 3 pull request that
  fixes the last one, so that `main` stays green.
- **It must not contradict** an ADR or the `kingsturn-ui` skill. If an ADR is wrong, tell me instead.

Give each change one line of reasoning in the pull request, and merge it before Job 3 starts.

## Job 3: review the whole codebase and fix what breaks the standards

Go through all hand-written code with subagents that run on **Claude Sonnet 5.6** (`model: "sonnet"` in the Agent tool;
have the first one tell you its exact model ID, which must be `claude-sonnet-5-6`). They find the places that break
`CODING_STANDARDS.md` and fix them on the spot. You lead: you split the work, judge every diff and merge.

**Scope.** The standards say to review only changed code, and to accept a pattern that is common in a file. Neither holds
for this job: everything is in scope. That is `backend/src`, `backend/tests`, `frontend/src`, `frontend/e2e`, `analysis/`
and `scripts/`, about 69,000 lines. The largest areas are `backend/tests` (16,000), `features/experiments` (9,400), the
backend adapters (8,300), `features/how-it-works` (7,200) and `features/games` (6,200). The last full audit is
`docs/reviews/2026-12-standards-audit.md`. Read it for what was decided then, not as a list of what is wrong now.

**How it should work:**

- One parent issue, and one sub-issue, branch and pull request per area. Split the areas so that no two subagents touch
  the same file, each can read its whole area, and you can read each diff in one sitting.
- Each subagent works in its own worktree with the brief in `docs/agents/subagent-brief.md`. Leave out the part about
  agreed seams, because this work adds no behaviour. Run at most three at once: each needs its own packages and database.
- Each subagent reads every file in its area, not a sample, and returns the list of files it read. For each problem it
  gives the rule ID, `file:line` and what it did about it.
- A fix for the standards does not change behaviour, and the existing tests stay green. If a real bug turns up, write a
  failing test first and fix it in a pull request of its own.
- If one pattern breaks a rule in many files, decide once: fix it everywhere, or change the rule and say why.
- Read every diff yourself. A subagent can be wrong in what it reports and in what it changes. Then follow the brief and
  `CLAUDE.md`: both reviews, the fixes that hold up, one full check, the pull request, and the merge on green.

**Never change these.** They are research data or history:

- prompts, Harness versions, Tool names and descriptions, reminders and every other text a Model receives;
- the values stored in or served from the database, and the definitions of the metrics and move classes;
- Alembic migrations that exist, the Opening book data, price table entries, and recorded or golden fixtures;
- generated files. Change their source and generate them again.

Leave alone how any screen looks, too. If a fix would change that, its pull request waits for me with screenshots. Before
you start on `features/how-it-works`, check that no "How it works" ticket is in progress. If one is, do that area last.

**It is finished when** every hand-written file has been read by a subagent, no MUST rule is broken without a reason I
can read, every pull request is merged with green checks, and `docs/reviews/` has one report with the number of problems
found and fixed per rule and per area, and everything you left with its reason.

## Working together

- I trust you to decide the details. Ask me only when a decision is mine, and collect the questions.
- If the usage limit gets close, finish the pull requests that are open, write the state into the parent issue and stop
  there, so that a new session can go on.
- At the end, tell me in plain language what changed, what you left and why, and what you could not check. Then rewrite
  `APPLIED.md` for the first machine: what it gets through git, and what has to be done there by hand. Delete this
  `PROMPT.md` in the same pull request, because its work is done.
