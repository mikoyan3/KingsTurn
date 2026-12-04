# Deployment

Target architecture: [ADR-0003](../adr/0003-azure-serverless-hosting.md). Azure resources are created
by hand — follow the [Azure portal setup guide](azure-portal-setup.md). Pipelines: `.github/workflows/cd.yml`.

## Pipeline

```mermaid
flowchart LR
    pr[Pull request] --> ci[CI: lint · types · tests<br/>image builds · compose smoke<br/>dev + prod proxy · docs gate]
    ci -->|squash merge| main[main]
    main --> pub[CD: publish images to GHCR<br/>sha-&lt;commit&gt; + latest]
    pub -->|AZURE_DEPLOY_ENABLED = true| migrate[CD: OIDC login →<br/>migration job on the<br/>release image]
    migrate -->|succeeded| deploy[CD: new revision of<br/>ca-kingsturn-api, ca-kingsturn-web]
    deploy --> verify[CD: /api/health/database<br/>ok + schema up to date]
```

## Current state

- ✅ Every merge to `main` publishes `ghcr.io/mikoyan3/kingsturn-api` and `kingsturn-web`
  (tags `latest` and `sha-<commit>`).
- ✅ Every merge to `main` deploys to Azure (`AZURE_DEPLOY_ENABLED=true`): migrate, roll out, verify
  (#46, [ADR-0018](../adr/0018-migrate-before-rollout-with-expand-only-migrations.md)).

## How a deploy works

1. The `deploy-azure` job runs in the GitHub environment **`production`** (add yourself as required
   reviewer there to approve each deploy manually).
2. `azure/login` exchanges GitHub's OIDC token for an Azure token as `id-kingsturn-github`; the federated
   credential only trusts `repo:mikoyan3/KingsTurn:environment:production`.
3. **Migrate:** `scripts/deploy/migrate-azure.sh` points the job `caj-kingsturn-migrate` at the
   release's API image, starts one execution and waits for *Succeeded*. Anything else fails the deploy
   before the apps change. (The job needs PostgreSQL running — start it first if it is stopped.)
4. **Roll out:** `az containerapp update --image …:sha-<commit>` creates a new **revision** of each app
   (API first, then web).
5. **Verify:** `scripts/deploy/check-database-health.sh` polls `https://<web app>/api/health/database`
   for up to 5 minutes until it reports `status: ok` and `schema_up_to_date: true`.

**Rolling back** = activate the previous revision in the portal (*Revisions and replicas*), or re-run
CD for an older commit. The schema stays at the newer migration — that is safe because migrations are
expand-only (ADR-0018); downgrade by hand only when a migration itself was wrong.

**Writing a migration:** only add (tables, nullable columns or columns with a server default, indexes).
Rename or drop in two releases: add the new shape and switch the code first, remove the old shape in a
later release. Give every migration a real `downgrade()` — the stairway test in
`backend/tests/test_migrations.py` fails otherwise.

## Cost guardrails

- Container Apps scale to zero (min replicas 0); the free monthly grant covers light use.
- **Stop PostgreSQL** when you are not working on or running experiments.
- Model tokens are the dominant cost: cheap models for development, per-Run budgets for experiments.
