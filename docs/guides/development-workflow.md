# Development workflow

How work flows from an idea to deployed, documented code. The same loop repeats for every phase.
Rationale: [ADR-0004](../adr/0004-github-issue-graph-workflow.md) (issue graph) and
[ADR-0005](../adr/0005-documentation-as-code.md) (docs as code).

```mermaid
flowchart LR
    idea([Idea / phase goal]) --> grill["/grill-with-docs<br/>shared understanding,<br/>ADRs, glossary"]
    grill --> spec["/to-spec<br/>spec issue"]
    spec --> tickets["/to-tickets<br/>sub-issues + blocked-by edges"]
    tickets --> frontier{{"frontier.py<br/>ready & unblocked"}}
    frontier --> impl["/implement in a worktree<br/>TDD → review → PR"]
    impl --> ci[CI + docs gate]
    ci --> merge[merge → issue closes]
    merge -->|unblocks dependents| frontier
    merge --> cd[CD → GHCR → Azure]
    merge --> reflect["journal · docs · /grill:roast at phase end"]
```

## The loop, step by step

### 1. Shape — *what* and *why* (you + Claude, interactive)

Start a fresh session. Describe the phase goal, then `/grill-with-docs`. Answer until there are no
open questions. Decisions become ADRs, new terms go into `CONTEXT.md`.
Foggy, multi-session territory → `/wayfinder` instead: it builds a map issue of decision tickets.
Unknown technology → a `type:spike` ticket with `/research` or `/prototype` first.

### 2. Specify — the spec issue

`/to-spec` in the same session. Read the resulting `type:spec` issue on GitHub; edit it directly if needed.
This issue is the contract every ticket is checked against.

### 3. Slice — the task graph

`/to-tickets #<spec>`. Claude proposes vertical slices (each one cuts through DB → API → UI → tests and
is demoable), with blocking edges. You review granularity and edges, then it publishes them as
**sub-issues** of the spec with native **blocked-by** dependencies, area labels and the phase milestone.

```powershell
uv run scripts/gh/graph.py <spec>      # Mermaid picture of the graph (paste into the spec issue)
uv run scripts/gh/frontier.py          # what can start right now
```

Tickets that need you (credentials, portal clicks, judgement) get `ready-for-human` instead.

### 4. Build — one ticket, one branch, one PR

For each frontier ticket, in a **fresh session** (Claude Code desktop: new session with a worktree):

```
/implement #<ticket>
```

which claims the ticket (assigns it), branches `feat/<n>-slug`, works test-first with `/tdd`, runs
type-checks and the full suite, reviews with `/code-review`, updates docs per the Definition of Done,
commits, and opens a PR with `Closes #<n>`. Use `/ship` to have Claude push and shepherd CI.

**Parallel orchestration.** When the frontier holds several tickets in *different areas*
(`area:backend` vs `area:frontend`), run them simultaneously — each in its own worktree session, or
ask one orchestrating session to drive them with `superpowers:subagent-driven-development`. Never run
two agents on tickets that touch the same files; the graph's edges and area labels tell you which are safe.

### 5. Verify & merge

- CI must be green: lint, format, types, tests, text hygiene, Docker build, Compose smoke test,
  browser tests, **docs gate**. `scripts/check.sh` runs the same checks locally first, except the
  Docker ones and the browser tests (`scripts/e2e.sh`). Claude watches the run itself
  (`gh pr checks <n> --watch`), so there is no need to tell it the checks are green.
- Review the PR yourself (you are the tech lead; Claude is the team). Ask for `/security-review`
  when the change touches secrets, auth, input handling or infra.
- **Squash-merge.** The issue closes, its dependents unblock, the frontier moves.
- CI runs again on `main`. Only when it succeeds does CD publish and deploy the images that run tested
  ([deployment guide](deployment.md), [ADR-0035](../adr/0035-cd-releases-the-images-ci-tested.md)).

### 6. Reflect — at the end of every phase

- Check `docs/thesis/journal.md` entries cover the phase; write a short phase summary entry.
- Update `docs/architecture/README.md` (runtime and deployment views) to match reality.
- `/grill:roast` for a deep audit → findings become tickets for the next phase.
- Cut a release: move `CHANGELOG.md` `[Unreleased]` → `[0.x.0]`, tag `v0.x.0`.

## Conventions

| Thing | Convention |
| --- | --- |
| Branches | `<type>/<issue>-<slug>` — `feat/12-move-validation`, `fix/30-pgn-export` |
| Commits | Conventional Commits; reference the issue: `feat(engine): validate SAN input (#12)` |
| PRs | One ticket each, `Closes #n`, template checklist complete, squash-merge |
| Phases | GitHub milestones; each starts with a spec and ends with a roast + release |
| Sessions | One ticket per session; `/clear` between tickets; `/handoff` when a session grows long |

## Repository settings

The workflows cannot protect themselves: whoever can push to `main` can change them. These two settings
close that gap (#45). They live on GitHub, not in the repository, so they are written down here.

### The `main` ruleset

**Settings → Rules → Rulesets → New ruleset → New branch ruleset.** Name `main`, enforcement status
**Active**, bypass list **empty**, target branches **Include default branch**. Tick:

- **Restrict deletions** and **Block force pushes**.
- **Require a pull request before merging**, required approvals **0**. GitHub does not let you approve
  your own PR, so with 1 nothing could be merged.
- **Require status checks to pass**. Add each check by its exact name, with **GitHub Actions** as source:

  | Check | Workflow |
  | --- | --- |
  | `Backend (lint · types · tests)` | CI |
  | `Dev scripts and text hygiene` | CI |
  | `Analysis notebooks (lint · run on the sample bundle)` | CI |
  | `Frontend (lint · format · types · tests · build)` | CI |
  | `Docker image (backend)` | CI |
  | `Docker image (frontend)` | CI |
  | `Compose smoke test` | CI |
  | `Browser end-to-end tests` | CI |
  | `Docs updated with code` | Docs gate |

  Leave *Require branches to be up to date* off: CI checks the merged result on `main` before CD releases it.

A required check that no longer exists blocks every PR. When you rename a CI job, change the ruleset too.

### The `production` environment

**Settings → Environments → production:**

- **Deployment branches and tags → Selected branches and tags → Add rule** → branch `main`. A workflow on
  any other branch then cannot use the environment, and Azure trusts nothing but this environment.
- **Required reviewers** → yourself. Leave **Prevent self-review** off, since you also start the releases.
  Every release then waits for you under **Actions → CD → Review deployments**. The next release waits
  behind it, so approve or reject each one.

## Claude sessions — practical rules

- **Fresh context per ticket.** Tickets are written to fit one context window; start clean.
- **`CLAUDE.md` is the persistent brain.** If you correct Claude twice about the same thing, the rule
  belongs in `CLAUDE.md` (or an ADR).
- **You approve outward-facing actions**: pushing, deploying, spending Azure credit, creating cloud resources.
- **Evidence over claims.** A ticket is done when commands were run and output shown, not when Claude says so.
