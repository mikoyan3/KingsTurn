# Deployment

Target architecture: [ADR-0003](../adr/0003-azure-serverless-hosting.md). Azure resources are created
by hand — follow the [Azure portal setup guide](azure-portal-setup.md). Pipelines: `.github/workflows/cd.yml`.

## Pipeline

```mermaid
flowchart LR
    pr[Pull request] --> ci[CI: lint · types · tests<br/>image builds · compose smoke<br/>browser tests · docs gate]
    ci -->|squash merge| main[CI on main: the same checks;<br/>builds the runtime images once<br/>and smoke-tests them]
    main -->|succeeded| pub[CD: copy those images to GHCR<br/>as sha-&lt;commit&gt;, same digest]
    pub -->|AZURE_DEPLOY_ENABLED = true| migrate[CD: OIDC login →<br/>migration job on the<br/>release image]
    migrate -->|succeeded| deploy[CD: new revision of<br/>ca-kingsturn-api, ca-kingsturn-web]
    deploy --> verify[CD: /api/health/database<br/>ok + schema up to date]
    verify --> signin[CD: anonymous visitors<br/>are refused]
    signin --> runner[CD: caj-kingsturn-runner gets the<br/>release image, between two Games]
    runner --> latest[CD: move the tag latest]
```

## Current state

- ✅ Every commit on `main` whose CI run succeeded is published as `ghcr.io/mikoyan3/kingsturn-api` and
  `kingsturn-web`, tag `sha-<commit>`. `latest` is the newest release whose deploy succeeded (#45,
  [ADR-0035](../adr/0035-cd-releases-the-images-ci-tested.md)).
- ✅ The same commits are deployed to Azure (`AZURE_DEPLOY_ENABLED=true`): migrate, roll out, verify
  (#46, [ADR-0018](../adr/0018-migrate-before-rollout-with-expand-only-migrations.md)).

A commit whose CI failed or was cancelled is neither published nor deployed. CD has no *Run workflow*
button: to deploy again, open the CD run → **Re-run all jobs**.

## How a deploy works

1. The `deploy-azure` job runs in the GitHub environment **`production`**, which should accept only `main`
   and ask you before each deploy ([settings](development-workflow.md#the-production-environment)).
2. `azure/login` exchanges GitHub's OIDC token for an Azure token as `id-kingsturn-github`; the federated
   credential only trusts `repo:mikoyan3/KingsTurn:environment:production`.
3. **Migrate:** `scripts/deploy/migrate-azure.sh` points the job `caj-kingsturn-migrate` at the
   release's API image, starts one execution and waits for *Succeeded*. Anything else fails the deploy
   before the apps change. (The job needs PostgreSQL running — start it first if it is stopped.)
4. **Roll out:** `az containerapp update --image …@sha256:<digest>` creates a new **revision** of each app
   (API first, then web). The CD run's summary says which commit the digests belong to.
5. **Verify:** `scripts/deploy/check-database-health.sh` polls `https://<web app>/api/health/database`
   for up to 5 minutes until it reports `status: ok` and `schema_up_to_date: true`. This is the one
   address that stays open without sign-in.
6. **Check sign-in** (once the repository variable `AZURE_SIGN_IN_ENABLED` is `true`):
   `scripts/deploy/check-sign-in.sh` fails the release unless the page redirects to sign-in and the API
   refuses an anonymous visitor ([ADR-0013](../adr/0013-entra-built-in-sign-in-single-researcher.md)).
7. **Update the Game runner job** (once `AZURE_RUNNER_JOB_NAME` is set):
   `scripts/deploy/update-runner-azure.sh` waits up to 45 minutes for the Game being played to end, then
   points `caj-kingsturn-runner` at the release's API image
   ([ADR-0034](../adr/0034-the-game-runner-job-plays-one-game-per-execution.md)). If it gives up, the
   old runner keeps working: press *Stop after current Game*, wait, re-run the job, and *Resume*.
8. **Move `latest`** to the two deployed digests.

Steps 6 and 7 are skipped until you have built [Parts 6 and 7](azure-portal-setup.md#part-6--sign-in-with-microsoft-entra)
of the portal guide, whose last steps set the two variables.

**Rolling back** = activate the previous revision in the portal (*Revisions and replicas*), or re-run
all jobs of an older commit's CD run (possible for 30 days). The schema stays at the newer migration — that is safe because migrations are
expand-only (ADR-0018); downgrade by hand only when a migration itself was wrong.

**Writing a migration:** only add (tables, nullable columns or columns with a server default, indexes).
Rename or drop in two releases: add the new shape and switch the code first, remove the old shape in a
later release. Give every migration a real `downgrade()` — the stairway test in
`backend/tests/test_migrations.py` fails otherwise.

## Cost guardrails

- Container Apps scale to zero (min replicas 0); the free monthly grant covers light use.
- **Stop PostgreSQL** when you are not working on or running experiments.
- Model tokens are the dominant cost: cheap models for development, Spending caps for Experiments.
