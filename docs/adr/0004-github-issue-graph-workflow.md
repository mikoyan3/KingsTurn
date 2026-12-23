# 0004. Drive all work through a GitHub issue dependency graph

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Work will be done by a human plus several AI agents in parallel. Parallel agents need to know which
tasks are ready (all prerequisites done), which are claimed, and how each task connects to the overall
goal. The workflow should be visible in GitHub and leave a traceable history for the thesis.

## Decision

- **Specs** (PRDs) are GitHub issues labelled `type:spec`, written with `/to-spec`.
- Specs are broken into **tickets** with `/to-tickets`: vertical tracer-bullet slices, each a GitHub
  **sub-issue** of its spec, with GitHub's native **"blocked by" issue dependencies** as edges.
  Together these form a directed acyclic task graph.
- The **frontier** = open tickets labelled `ready-for-agent`, with no open blockers and no assignee.
  `scripts/gh/frontier.py` computes it; `scripts/gh/graph.py` renders the graph as Mermaid.
- An orchestrating Claude session dispatches one worker per frontier ticket, each in its own git
  worktree/branch. A worker claims (assigns) the ticket, implements it test-first, opens a PR with
  `Closes #n`. Merging closes the ticket, which unblocks its dependents and moves the frontier forward.
- Phases are GitHub **milestones**. Labels are defined in `.github/labels.json`.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Local markdown tickets (`.scratch/`) | Invisible on GitHub, no linkage to PRs/CI. |
| Linear / Jira | Extra tool and account; GitHub now has native sub-issues and dependencies. |
| A static task list in a plan file | No claim/lock semantics; parallel agents collide. |

## Consequences

- Requires the `gh` CLI authenticated with `repo` and `project` scopes.
- Ticket quality determines agent output quality: tickets need acceptance criteria and blocking edges.

## Amendment (2026-12-23, #317): a phase is a spec, not a milestone

In 317 issues and pull requests no milestone was ever created. A phase is a spec issue with its tickets, and
the live graph in the spec shows how far it is. The workflow guide no longer mentions milestones.
