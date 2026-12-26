# KingsTurn — agent instructions

KingsTurn is a bachelor's thesis project: a platform that makes AI models play chess against each other
under controlled **harness configurations** (system prompts, MCP tools, reasoning settings), records
every decision, and compares models on the results. See `CONTEXT.md` for the domain language and
`docs/README.md` for the documentation map.

The project is built incrementally: features are discovered as we go, so prefer small, reversible steps.

## Repository layout

| Path | What lives there |
| --- | --- |
| `backend/` | Python 3.13 API + match engine (FastAPI, python-chess, MCP). Hexagonal: `domain` → `application` → `adapters`. |
| `frontend/` | React 19 + TypeScript SPA (Vite). |
| `analysis/` | Notebooks that read Experiment Export bundles and regenerate thesis figures; a uv project of its own (`analysis/README.md`). |
| `docs/` | All documentation. Start at `docs/README.md`. |
| `scripts/` | Dev tooling: bootstrap, GitHub issue-graph helpers (`scripts/gh/`). |
| `.github/` | CI/CD workflows, issue/PR templates, label definitions. |

## Commands

```bash
docker compose up --build            # full local stack: web :5173, api :8000, postgres
scripts/check.sh                     # what CI runs, on the host; --fast skips the test suites
docker compose up -d db && (cd backend && uv run pytest)   # backend tests, fast loop (no URL needed)
docker compose run --rm api uv run pytest                  # backend tests in the container (+ Stockfish)
uv run scripts/gh/frontier.py        # list GitHub issues that are ready and unblocked
```

Shell, Docker, gh/az and CI-watching gotchas on these Windows machines: `docs/agents/shell-and-tools.md`.

## Working rules

1. **Every change starts from a GitHub issue.** Branch name: `<type>/<issue>-<slug>` (e.g. `feat/12-move-validation`).
   PR body contains `Closes #<issue>`. One issue → one PR. Before filing an issue, search the existing
   ones and write new ones with `/to-spec` / `/to-tickets` (see `docs/agents/issue-tracker.md`).
   Do what the issue asks. Other work you notice goes into a list in your final answer, not into the PR.
2. **Test first** (`/tdd`): red → green at the public seam of the module, one slice at a time; refactoring
   belongs to the review. Seams named in the spec or ticket are already agreed. No untested domain logic.
3. **Conventional Commits** (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `ci:`, `build:`).
4. **Dependency rule (backend):** `domain` imports nothing from `application` or `adapters`;
   `application` imports only `domain`; adapters implement ports defined in `application`. No SDK/vendor
   types in `domain`.
5. **No secrets in code or images.** Local: `.env` (git-ignored, see `.env.example`). Azure: Key Vault + managed identity.
6. Use the vocabulary in `CONTEXT.md`. A new domain term gets added there in the same PR. Where a skill
   says `GLOSSARY.md`, it means `CONTEXT.md`.
7. A decision that is hard to reverse or that a future reader would question gets an ADR in `docs/adr/`.
8. **No AI attribution anywhere**: no `Co-Authored-By: Claude` trailers in commits, no "Generated with
   Claude Code" lines in PRs or squash messages. The repo owner is the sole author.
9. **Pull requests**: a ticket ends merged, not committed. After the checks below, Claude pushes the
   branch, opens the PR, watches CI itself (`gh pr checks <n> --watch`), and squash-merges once every
   check on the head commit is green, writing a clean squash message (no AI trailers) and deleting the
   branch. A ticket that changes how a screen looks stops at the open PR: Claude shows the owner
   screenshots in both themes, beside the reference picture if there is one, and merges once they say it
   looks right.
10. **Azure: the owner builds every *new kind* of resource by hand in the portal** (learning goal); Claude
    writes the step-by-step portal guide in `docs/guides/`. Once the owner has built a kind of resource
    (e.g. a Container App), Claude may create or change more of that kind with the Azure CLI, and documents
    the commands. See ADR-0011.
11. **Decisions go into the thesis docs in the same turn**: every design or methodology decision the
    owner and Claude agree on is written into `docs/thesis/research-design.md` (one section per decision:
    the choice, the reasoning, the alternatives rejected), plus an ADR or `CONTEXT.md` entry where it
    applies. Do not batch them up for later.
12. **Coding standards:** every line of code follows `CODING_STANDARDS.md`, which loads with this file (last
    section). Keep to its rules from the first line you write; the review only confirms it.
13. **Frontend work starts with the `kingsturn-ui` skill:** load it with the Skill tool before you plan or change
    anything in `frontend/`, a test or a small fix included. It does not load by itself.

## How much to check

1. **While building:** the test file of the slice you are on, and the types of what you touched.
2. **When the ticket is built:** look at a changed screen the way the `kingsturn-ui` skill asks. Go through
   the checklist at the end of `CODING_STANDARDS.md` against your own diff, and fix what it turns up.
   Commit, then run both reviews: `mattpocock-skills:code-review` (coding standards and the ticket) and the
   built-in `/code-review high` (bugs). They find different things. Judge each finding yourself, and fix the
   ones that hold up in one round. A change to secrets, sign-in, input handling or infrastructure also gets
   `/security-review`.
3. **Then, once, before the push:** `scripts/check.sh`, and `scripts/e2e.sh <file>` for a browser test you
   wrote or changed. This is the full run `/implement` asks for. It comes after the reviews because
   their fixes would make an earlier run stale. In a new worktree run `npm ci` in `frontend/` first: without
   packages the script skips the frontend and still passes.
4. **On the PR:** CI repeats these checks and adds the production build, the Docker images, all browser
   tests and the docs gate. Don't re-run locally what passed and hasn't changed.

These limits don't hold where a mistake is expensive: a migration, Spending caps and the Game queue, the
Agent loop, Tools, prompts and metrics (a mistake there spoils research data), or a bug that is hard to
reproduce. Check those until the PR can say what you tested and why that is enough. Benchmark, or compare old
and new versions, only when the ticket asks for it.

## Working context

These facts live here instead of in Claude's per-machine memory, so every machine and account gets them
from `git clone`.

- **Owner:** bachelor's thesis student (ETF Belgrade). Prefers doing things properly over doing them fast,
  and wants a senior-level workflow (issue graph, TDD, CI/CD, reviews). The thesis is written in
  Serbian; the app UI, code and docs stay in English.
- **Machines:** Windows with `winget`, more than one (`docs/guides/new-machine-setup.md`).
  `scripts/bootstrap-dev.ps1` installs the project's own tools.
- **Azure for Students subscription:** a policy allows only the regions `italynorth`, `belgiumcentral`,
  `denmarkeast`, `francecentral` and `polandcentral`. The default is `francecentral`; PostgreSQL lives in
  `polandcentral` (`psql-kingsturn-pol`) because B1ms was unavailable in France Central and Italy North.
  Credit is limited: never pick a SKU larger than B1ms for the database, prefer scale-to-zero, use GHCR
  instead of ACR, and **state the cost before provisioning anything**. Create Container Apps environments
  with the CLI (`--environment-mode WorkloadProfiles`); the portal wizard makes Express ones.
- **Editing files:** use the Edit/Write tools for source and docs; inline-script edits have corrupted
  files here (see `docs/agents/shell-and-tools.md`).

## Definition of Done (documentation is part of done)

A ticket is done only when **all** of these hold — the PR template repeats this list:

- [ ] Tests written first and passing; CI green.
- [ ] Code follows `CODING_STANDARDS.md`: its checklist is done, no MUST rule is broken, and a SHOULD not
      followed is explained in the PR.
- [ ] `CHANGELOG.md` → `## [Unreleased]` has a line for any user-visible or architectural change.
- [ ] Docs updated where behaviour changed: `docs/architecture/`, `docs/guides/`, API docstrings
      (they feed the generated OpenAPI docs), `CONTEXT.md` for new terms, an ADR for new decisions.
- [ ] `docs/thesis/journal.md` has a dated entry: what was built, why, what was surprising, open questions,
      and how many MUST rules the standards review found broken. This is raw material for the thesis write-up — capture the *reasoning*, not just the outcome.
- [ ] Experiment-relevant changes (prompts, tools, metrics, model configs) are recorded in
      `docs/thesis/experiments.md` so results stay reproducible.

CI enforces a docs gate: a PR that changes `backend/src`, `frontend/src` or `infra/` without touching
`docs/`, `CONTEXT.md` or `CHANGELOG.md` fails unless it carries the `docs:not-needed` label.

## Agent skills

### Issue tracker

Issues, specs and tickets live in GitHub Issues for `mikoyan3/KingsTurn`, with native sub-issues and
"blocked by" dependencies forming the task graph. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`).
See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Orchestrating subagents

Each ticket subagent gets the brief in `docs/agents/subagent-brief.md`.

## Coding standards

The rules of rule 12, loaded here so that every session has them before it writes code:

@CODING_STANDARDS.md
