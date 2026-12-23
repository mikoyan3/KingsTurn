# Issue tracker: GitHub

Issues, specs and tickets for this repo live as GitHub issues in `mikoyan3/KingsTurn`.
Use the `gh` CLI for all operations. Helper scripts live in `scripts/gh/` (run with `uv run`).

## Conventions

- **Before creating an issue, search the open and closed ones** (`gh issue list --state all --search
  "<words>" --json number,title,state`) and name in your answer every existing issue that already
  covers the work. File only what nothing covers, and link the related ones in the new body.
- **Specs and tickets are written with `/to-spec` and `/to-tickets`** (mattpocock-skills), so every
  issue has the same shape: Parent, What to build, Acceptance criteria, Blocked by. Link them with
  `scripts/gh/link.py` (below).
- **Create an issue**: `gh issue create --title "..." --body-file <file> --label "..."`.
- **Read an issue**: `gh issue view <number> --json title,body,state,labels,comments`. Don't use
  `gh issue view <number> --comments`: it prints the comments only, so nothing for an issue without any.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with `--label` / `--state` filters.
- **Comment**: `gh issue comment <number> --body "..."`
- **Labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`. Label set: `.github/labels.json` (sync with `uv run scripts/gh/sync_labels.py`).
- **Close**: `gh issue close <number> --comment "..."` — normally done by merging a PR containing `Closes #<number>`.

Infer the repo from `git remote -v`; `gh` does this automatically inside the clone.

## Issue types (labels)

| Label | Use |
| --- | --- |
| `type:spec` | A PRD/spec produced by `/to-spec`. Parent of its tickets. |
| `type:feature` | A vertical slice that delivers behaviour. |
| `type:bug` | Something broken. |
| `type:spike` | Time-boxed research/prototype answering a question; output is a doc/ADR, not production code. |
| `type:chore` | Tooling, CI, dependencies, refactors without behaviour change. |
| `type:docs` | Documentation-only work (e.g. thesis chapter material). |

Area labels (`area:backend`, `area:frontend`, `area:infra`, `area:ai`, `area:mcp`, `area:data`, `area:docs`)
tell an orchestrator which tickets can safely run in parallel (different areas → fewer conflicts).

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Task graph operations (used by `/to-tickets`, `/wayfinder`, orchestration)

- **Parent / child**: a ticket is a GitHub **sub-issue** of its spec (or wayfinder map):
  `uv run scripts/gh/link.py sub <parent> <child>`.
- **Blocking edge**: GitHub's native issue dependencies:
  `uv run scripts/gh/link.py blocked-by <issue> <blocker>`.
  (Under the hood: `gh api --method POST repos/<owner>/<repo>/issues/<issue>/dependencies/blocked_by -F issue_id=<blocker database id>`;
  the database id comes from `gh api repos/<owner>/<repo>/issues/<n> --jq .id`, not the `#number`.)
  Fallback where dependencies are unavailable: a `Blocked by: #<n>, #<n>` line at the top of the body.
  A ticket is unblocked when every blocker is closed.
- **Frontier query**: `uv run scripts/gh/frontier.py [--parent <spec>]` — open `ready-for-agent`
  tickets with zero open blockers and no assignee, in issue order.
- **Graph view**: `uv run scripts/gh/graph.py <spec>` prints a Mermaid graph of the spec's tickets and edges.
- **Live graph in the issue (#70)**: label a parent issue `task-graph` and its description gets a
  `## Task graph` section (between `<!-- task-graph:start -->` and `<!-- task-graph:end -->`) that the
  `issue-graph` workflow keeps current — on issue events, every 30 minutes, and on demand
  (`gh workflow run issue-graph.yml`, or locally `uv run scripts/gh/graph.py <n> --update`). Colours:
  green done (closed), blue in progress (assigned — so **claim a ticket by assigning it**), orange ready
  (unblocked and `ready-for-agent`), grey dashed blocked, white todo. Arrows run from blocker to blocked.
  **Right after `/to-tickets` publishes the tickets**, add `task-graph` to the parent and remove its
  `ready-for-agent`, so no worker takes the whole parent. These two labels are the exception to that
  skill's "do not modify any parent issue".
- **Claim**: `gh issue edit <n> --add-assignee @me` — the worker's first write, so two agents never take the same ticket.
- **Resolve**: merge the PR (`Closes #n`). For decision tickets: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue labelled `wayfinder:map`; child tickets are sub-issues
labelled `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`), with blocking edges as above.
