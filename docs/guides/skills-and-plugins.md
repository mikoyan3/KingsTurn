# Claude Code skills & plugins — which one, when

A **skill** is a packaged set of instructions Claude loads for a specific kind of task. Some load
automatically when the task matches; others only run when *you* type `/<name>` (marked 👤 below).
A **plugin** bundles skills, slash commands, sub-agents, hooks and MCP servers (tool connections).

> **Where they come from:** the project's plugins are declared in `.claude/settings.json`, so a trusted
> clone on any machine and any Claude account gets the same set (see
> [new-machine-setup.md](new-machine-setup.md)). Connectors such as Context7 and Microsoft Learn, and the
> Anthropic skills (docs, pdf, docx…), belong to the Claude account and are turned on per account.

> Rule of thumb: you drive the *process* skills (grill → spec → tickets → implement → review);
> Claude pulls in the *domain* skills (Docker, Azure, UI, dataviz) on its own when the work touches them.

## Your requested skills — where they are

| You asked for | Lives as | How to use |
| --- | --- | --- |
| grill-me | `/grill-me` 👤 (Matt Pocock plugin) | Relentless interview to sharpen an idea. `/grill-with-docs` does the same **and** writes ADRs + glossary entries as decisions land — prefer it in this repo. |
| write-a-prd | renamed **`/to-spec`** 👤 | Turns the current conversation into a spec issue on GitHub. No interview — run it *after* grilling. |
| prd-to-issues | renamed **`/to-tickets`** 👤 | Breaks a spec into vertical-slice tickets as **sub-issues with native "blocked by" edges** → the task dependency graph. |
| tdd | `/tdd` (auto) | Red → green → refactor at public seams. `/implement` 👤 uses it automatically. |
| ci-cd-pipeline-builder | **not installed** | Not in your plugin catalog (it comes from a third-party skills repo). The CI/CD here was built with the Docker + Azure skills instead; it can be added as a project skill on request. |

Configuration these skills read: `docs/agents/*.md` (issue tracker = GitHub, triage labels, domain docs)
and the `## Agent skills` block in `CLAUDE.md`. (This is what `/setup-matt-pocock-skills` produces —
already done.)

## The skill map, by phase of work

### 1. Shaping ideas (before code)

| Skill | Use it when |
| --- | --- |
| `/grill-with-docs` 👤, `/grill-me` 👤 | Any new feature/phase idea. Ends with shared understanding + ADRs. |
| `/wayfinder` 👤 | An area is too big/foggy for one session (e.g. "how should MCP tool use be evaluated?"). Builds a map issue of decision tickets and resolves them one by one. |
| `/research` (auto) | Primary-source research saved as a Markdown note in the repo (APIs, papers, provider limits). |
| `/prototype` (auto) | Throwaway code to answer a design question (UI feel, state model). |
| `superpowers:brainstorming` (auto) | Lighter-weight idea → design conversation. Overlaps with grilling; use grilling for anything that becomes a spec. |
| `anthropic-skills:deep-research` | Multi-source literature review — e.g. *related work* for the thesis (LLM chess benchmarks). |
| `/teach` 👤 | Have Claude teach you a concept inside this repo (e.g. MCP, Bicep, Elo). |

### 2. Planning work (spec → task graph)

| Skill | Use it when |
| --- | --- |
| `/to-spec` 👤 | After grilling: publish the spec as a `type:spec` issue. |
| `/to-tickets` 👤 | Slice the spec into sub-issue tickets with blocking edges and `ready-for-agent` labels. |
| `/triage` 👤 | Process incoming bugs/ideas through `needs-triage` → `ready-for-agent`/`ready-for-human`. |
| `domain-modeling` / `codebase-design` (auto) | Sharpening `CONTEXT.md` terms; designing module interfaces ("deep modules"). |

### 3. Building

| Skill | Use it when |
| --- | --- |
| `/implement` 👤 | Implement one ticket: TDD at agreed seams, typecheck, full tests, then `/code-review`, commit. |
| `/tdd` | Building any behaviour test-first. |
| `superpowers:subagent-driven-development` | Orchestrate several frontier tickets with fresh sub-agents + review between tasks. |
| `superpowers:dispatching-parallel-agents` / `using-git-worktrees` | Run independent tickets in parallel, each in its own worktree. |
| `mattpocock-skills:diagnosing-bugs`, `superpowers:systematic-debugging` | Hard bugs / regressions: reproduce → hypothesise → prove. |
| `superpowers:verification-before-completion` | Before claiming anything is done: run the commands, show the evidence. |
| `/wizard` 👤 | Generate a step-by-step script for things only you can do (portal clicks, secrets). |

**Domain skills Claude loads by itself:**

| Area | Skills / tools |
| --- | --- |
| Docker | `docker-project-foundations`, `docker-build-strategies`, `docker-compose-patterns`, `docker-destructive-guardrails` (asks before anything that deletes data) |
| Azure | `azure-prepare` → `azure-validate` → `azure-deploy`; `microsoft-foundry` / `azure-ai` (models); `azure-cost`, `azure-diagnostics`, `appinsights-instrumentation`, `entra-app-registration`, `azure-resource-visualizer`; **Azure MCP** tools; **Microsoft Learn MCP** for official docs |
| Libraries | **Context7 MCP** — current docs for FastAPI, React, Vite, python-chess… (important: our toolchain versions are newer than any model's training data) |
| AI providers | `claude-api` (Anthropic models), `microsoft-foundry` (Azure-hosted models) |
| UI / UX | **`kingsturn-ui`** (project skill: our component, table, chart and chessboard conventions; read first), **shadcn MCP** (browse and add shadcn/ui registry components; see below), `ui-ux-pro-max` (design system, styles, palettes), `frontend-design` (distinctive visual direction), `design:accessibility-review`, `design:ux-copy`, `design:design-critique`, Figma MCP, **Playwright MCP** (drive the real app in a browser) |
| Charts | `dataviz` — every chart in the UI and every figure in the thesis |

**Project MCP servers** (`.mcp.json` at the repo root, shared with everyone who clones the repo):

| Server | What it gives Claude |
| --- | --- |
| `shadcn` (`npx shadcn@latest mcp`) | Search and view components in the shadcn/ui registry and add them with the CLI, using `frontend/components.json`. The `kingsturn-ui` skill says to check it before writing a component that may already exist. Claude Code asks once to approve a project MCP server; check it with `/mcp`. |

### 4. Reviewing & shipping

| Skill | Use it when |
| --- | --- |
| `/code-review` | Review a diff/branch/PR for bugs. Matt Pocock's `code-review` additionally checks *spec* conformance against the ticket. |
| `/simplify` | Clean-up pass on changed code (reuse, efficiency) — after it works. |
| `/security-review` | Before merging anything touching auth, secrets, user input or infra. |
| `/commit`, `/commit-push-pr` | Conventional commit; commit + push + open PR. |
| `/ship` 👤, `/steward` 👤 | Let Claude push, open the PR and babysit CI/review comments until merged (it never merges itself). |
| `/grill:roast` | Deep multi-angle audit (architecture, security, edge cases, error handling, testing) — run at the **end of each phase**. |
| `/clean_gone` | Delete local branches whose remote was merged/deleted. |

### 5. Documentation & thesis

| Skill | Use it when |
| --- | --- |
| `domain-modeling` | Keeping `CONTEXT.md` and ADRs current. |
| `/handoff` 👤 | Compact a long session into a document so a fresh session can continue. |
| `anthropic-skills:doc-coauthoring` | Writing thesis chapters with structured feedback loops. |
| `anthropic-skills:docx` / `pdf` / `pptx` | Export the thesis (Word/PDF) and the defense presentation. |
| `writing-for-agents` | Editing `CLAUDE.md`, skills, or agent-facing docs. |

### Session & tooling hygiene

| Skill | Use it when |
| --- | --- |
| `/fewer-permission-prompts` | After a few sessions: proposes an allow-list of safe read-only commands so you get fewer approval prompts. You review and accept it. |
| `/loop`, `/schedule` | Recurring checks (e.g. a nightly benchmark Run in the cloud). |
| `anthropic-skills:consolidate-memory` | Occasional clean-up of Claude's memory notes. |

## Plugins you can switch off for this project

- **Vercel** — we deploy to Azure; its hooks add context to every session for nothing. Disable it in
  the app's plugin settings for this project.
- **docker-agent-\*** (cagent) skills — for building Docker-hosted agents; not needed unless we later
  package an Agent as a container.

## Overlaps — the chosen default

| Job | Default | Alternative |
| --- | --- | --- |
| Interview / design | `/grill-with-docs` | `superpowers:brainstorming` |
| Plan into tasks | `/to-spec` + `/to-tickets` (GitHub issues) | `superpowers:writing-plans` (local plan file) |
| Execute a plan | `/implement` per ticket; `subagent-driven-development` for batches | `superpowers:executing-plans` |
| TDD | `/tdd` (Matt Pocock) | `superpowers:test-driven-development` |
| Debugging | `diagnosing-bugs` | `superpowers:systematic-debugging` |
