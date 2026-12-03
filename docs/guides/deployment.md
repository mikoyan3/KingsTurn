# Deployment

Target architecture: [ADR-0003](../adr/0003-azure-serverless-hosting.md). Azure resources are created
by hand — follow the [Azure portal setup guide](azure-portal-setup.md). Pipelines: `.github/workflows/cd.yml`.

## Pipeline

```mermaid
flowchart LR
    pr[Pull request] --> ci[CI: lint · types · tests<br/>image builds · compose smoke<br/>dev + prod proxy · docs gate]
    ci -->|squash merge| main[main]
    main --> pub[CD: publish images to GHCR<br/>sha-&lt;commit&gt; + latest]
    pub -->|AZURE_DEPLOY_ENABLED = true| deploy[CD: OIDC login →<br/>new revision of<br/>ca-kingsturn-api, ca-kingsturn-web]
```

## Current state

- ✅ Every merge to `main` publishes `ghcr.io/mikoyan3/kingsturn-api` and `kingsturn-web`
  (tags `latest` and `sha-<commit>`).
- ⏳ The Azure deploy job is skipped until Part 1 of the portal guide is done and
  `AZURE_DEPLOY_ENABLED=true` is set.

## How a deploy works

1. The `deploy-azure` job runs in the GitHub environment **`production`** (add yourself as required
   reviewer there to approve each deploy manually).
2. `azure/login` exchanges GitHub's OIDC token for an Azure token as `id-kingsturn-github`; the federated
   credential only trusts `repo:mikoyan3/KingsTurn:environment:production`.
3. `az containerapp update --image …:sha-<commit>` creates a new **revision** of each app (API first,
   then web). Rolling back = activate the previous revision in the portal
   (*Revisions and replicas*), or re-run CD for an older commit.

## Cost guardrails

- Container Apps scale to zero (min replicas 0); the free monthly grant covers light use.
- **Stop PostgreSQL** when you are not working on or running experiments.
- Model tokens are the dominant cost: cheap models for development, per-Run budgets for experiments.
