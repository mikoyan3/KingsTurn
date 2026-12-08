# 0028. The repository is public

- **Status:** Accepted
- **Date:** 2026-12-08
- **Issue / PR:** #177

## Context

On 2026-12-08 GitHub warned that the private repository had used 1,800 of the 2,000 Actions minutes
included each month, with 25 days left in the billing cycle. GitHub bills every job as at least one
full minute. The biggest consumer was the issue-graph workflow (#70): its 30-minute schedule alone
comes to about 1,440 billed runs a month, and bursts of issue events start dozens more. CI (six jobs on
every PR and again on every push to `main`) and CD (two image builds per merge) made up the rest.

Without a change, Actions would either stop working (with a $0 budget) or start costing money. The
workflow in `CLAUDE.md` depends on Actions: a PR is merged only once every check is green, and every
push to `main` publishes images and deploys.

## Decision

Make `mikoyan3/KingsTurn` public. GitHub-hosted standard runners are free and unlimited for public
repositories, so every workflow stays as it is.

Before the switch, the whole git history was scanned for secrets. It holds only the documented
development and CI placeholders (`kingsturn-dev-only`, `kingsturn-ci-only`) and a fake test value.
Azure signs in through OIDC federated credentials, and real secrets live in `.env` (git-ignored) and in
Azure, so nothing secret becomes visible.

The GHCR image packages have their own visibility setting, which this change does not touch. They were
published as private, and Azure pulls them with the `read:packages` token.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Stay private and trim usage: drop the issue-graph schedule, stop re-running CI on `main`, merge jobs, add path filters | Gets to roughly 200–400 minutes a month, but costs coverage and needs constant attention to the budget as the project grows. |
| Self-hosted runner on the owner's PC | CI runs only while that PC is on, adds upkeep, and runs workflow code on a personal machine. |
| Pay for minutes beyond the quota | Ongoing cost on a student budget, for a problem a free option solves. |

## Consequences

- Actions minutes are no longer a constraint. The issue-graph schedule, CI and CD stay unchanged.
- The code, the docs (including `docs/thesis/`) and the issue history are visible to anyone. This is
  acceptable for a thesis project and lets reviewers read the work directly.
- Docs and resource names (for example the PostgreSQL host name) are visible. They identify
  resources but grant no access; the database still needs its password and firewall rules.
- Any future secret committed by mistake is exposed at once, so rule 5 of `CLAUDE.md` (no secrets in
  code or images) matters more than before.
