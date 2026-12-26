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

## The five you run yourself

| Skill | When | What you get |
| --- | --- | --- |
| `/grill-with-docs` 👤 | A new feature or phase idea, in a fresh session | A relentless interview; ADRs and glossary terms are written as decisions land |
| `/to-spec` 👤 | Right after, in the same session | The conversation as a `type:spec` issue, without another interview |
| `/to-tickets` 👤 | Next, still in that session | Vertical slices as **sub-issues with native "blocked by" edges**: the task graph |
| `/implement #<n>` 👤 | One ticket, in a fresh session | Test-first code, both reviews, one full check, and a merged PR (`CLAUDE.md` rule 9) |
| `/improve-codebase-architecture` 👤 | About once a week, in a fresh session | A report of candidates; the one you pick becomes a spec or ticket |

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
| `/implement` 👤 | Implement one ticket, from the claim to the merged PR. |
| `/implement-spec` 👤 | A whole spec with sub-agents. Not used here: it puts every ticket on one branch, and this repo keeps one PR per issue. |
| `/tdd` | Building any behaviour test-first. |
| `mattpocock-skills:diagnosing-bugs` | Hard bugs / regressions: reproduce → hypothesise → prove. |
| `/wizard` 👤 | Generate a step-by-step script for things only you can do (portal clicks, secrets). |

**Domain skills Claude loads by itself:**

| Area | Skills / tools |
| --- | --- |
| Docker | `docker-project-foundations`, `docker-build-strategies`, `docker-compose-patterns`, `docker-destructive-guardrails` (asks before anything that deletes data) |
| Azure | `azure-prepare` → `azure-validate` → `azure-deploy`; `microsoft-foundry` / `azure-ai` (models); `azure-cost`, `azure-diagnostics`, `appinsights-instrumentation`, `entra-app-registration`, `azure-resource-visualizer`; **Azure MCP** tools; **Microsoft Learn MCP** for official docs |
| Libraries | **Context7 MCP** — current docs for FastAPI, React, Vite, python-chess… (important: our toolchain versions are newer than any model's training data) |
| AI providers | `claude-api` (Anthropic models), `microsoft-foundry` (Azure-hosted models) |
| UI / UX | **`kingsturn-ui`** (project skill: our component, table, chart and chessboard conventions; read first), **shadcn MCP** (browse and add shadcn/ui registry components; see below), `ui-ux-pro-max` (design system, styles, palettes), `frontend-design` (distinctive visual direction), Figma MCP, **Playwright MCP** (drive the real app in a browser) |
| Charts | `dataviz` — every chart in the UI and every figure in the thesis |

**Project MCP servers** (`.mcp.json` at the repo root, shared with everyone who clones the repo):

| Server | What it gives Claude |
| --- | --- |
| `shadcn` (`npx shadcn@latest mcp`) | Search and view components in the shadcn/ui registry and add them with the CLI, using `frontend/components.json`. The `kingsturn-ui` skill says to check it before writing a component that may already exist. Claude Code asks once to approve a project MCP server; check it with `/mcp`. |

### 4. Reviewing & shipping

| Skill | Use it when |
| --- | --- |
| `code-review`, twice | Two skills share the name, and every ticket gets both before its first push: Matt Pocock's checks the coding standards and the ticket, the built-in `/code-review high` looks for bugs. |
| `/simplify` | Clean-up pass on changed code (reuse, efficiency) — after it works. |
| `/security-review` | Before merging anything touching auth, secrets, user input or infra. |
| `/commit`, `/commit-push-pr` | Conventional commit; commit + push + open PR. |
| `/ship` 👤, `/steward` 👤 | Push, open the PR and look after CI and review comments, but never merge. Not needed for tickets: rule 9 covers all of it. |
| `/grill:roast` | Deep multi-angle audit (architecture, security, edge cases, error handling, testing) — run at the **end of each phase**. |
| `/clean_gone` | Delete local branches whose remote was merged/deleted. |

### 5. Documentation & thesis

| Skill | Use it when |
| --- | --- |
| `domain-modeling` | Keeping `CONTEXT.md` and ADRs current. |
| `/handoff` 👤 | Compact a long session into a document so a fresh session can continue. |
| `anthropic-skills:docx` / `pdf` / `pptx` | Export the thesis (Word/PDF) and the defense presentation. |
| `writing-for-agents` | Editing `CLAUDE.md`, skills, or agent-facing docs. |

### Session & tooling hygiene

| Skill | Use it when |
| --- | --- |
| `/fewer-permission-prompts` | After a few sessions: proposes an allow-list of safe read-only commands so you get fewer approval prompts. You review and accept it. |
| `/loop`, `/schedule` | Recurring checks (e.g. a nightly benchmark in the cloud). |
| `/doctor prompt-audit` | After a new Claude model comes out: finds instructions written for older models. |

## Plugins switched off for this project

`.claude/settings.json` turns these off. The first two have two entries each, because a plugin's ID ends in where it came from:
`superpowers@claude-plugins-official` is the copy from the marketplace, and `superpowers@synced` is the copy that comes
with the claude.ai account ([setup guide, step 5](new-machine-setup.md)). Turning off one leaves the other on. To get a
plugin back, set the marketplace entry to `true`.

- **superpowers**: its start-up text tells Claude to brainstorm and to invoke skills before any reply, and its
  planning, TDD and debugging skills double the Matt Pocock ones that are the default here.
- **design**: `kingsturn-ui` holds this project's own rules for words, contrast and keyboard use, and the
  plugin's seven servers each ask for a sign-in.
- **vercel**, **csharp-lsp** and **jdtls-lsp**: they come only with the claude.ai account, so each has one entry, `@synced`.
  KingsTurn runs on Azure and has no C# or Java, and no session used them.
