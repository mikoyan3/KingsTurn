# Deployment

Target architecture: [ADR-0003](../adr/0003-azure-serverless-hosting.md) (status: *Proposed* until
approved). Pipelines: `.github/workflows/cd.yml`.

## Pipeline

```mermaid
flowchart LR
    pr[Pull request] --> ci[CI: lint · types · tests<br/>image build · compose smoke · docs gate]
    ci -->|squash merge| main[main]
    main --> pub[CD: publish images to GHCR<br/>sha-&lt;commit&gt; + latest]
    pub -->|AZURE_DEPLOY_ENABLED = true| deploy[CD: OIDC login →<br/>Container Apps rollout<br/>SPA → Static Web Apps]
```

## Current state

- ✅ Every merge to `main` publishes `ghcr.io/mikoyan3/kingsturn-api` and `kingsturn-web` images.
- ⏳ Azure deployment job exists but is **disabled** until infrastructure is provisioned.

## Enabling Azure deployment (infrastructure phase)

These steps are carried out as tickets in the infrastructure phase; listed here so the path is clear.

1. **Approve ADR-0003** and the expected monthly cost.
2. **Register resource providers** (one-time, free):
   `az provider register -n Microsoft.App` (and `Microsoft.DBforPostgreSQL`, `Microsoft.CognitiveServices`,
   `Microsoft.KeyVault`, `Microsoft.OperationalInsights`, `Microsoft.Web`).
3. **Provision with azd + Bicep** (`infra/`, `azure.yaml`): `azd env new kingsturn-dev`,
   `azd env set AZURE_LOCATION francecentral`, `azd provision`.
4. **Federate GitHub → Azure**: `azd pipeline config` creates an Entra app with a federated credential
   for this repo and writes the `AZURE_CLIENT_ID` / `AZURE_TENANT_ID` / `AZURE_SUBSCRIPTION_ID` variables.
5. **Set repository variables**: `AZURE_RESOURCE_GROUP`, `AZURE_API_APP_NAME`, `API_BASE_URL`,
   and the secret `AZURE_STATIC_WEB_APPS_API_TOKEN`; finally `AZURE_DEPLOY_ENABLED=true`.
6. Create a GitHub **environment** `production` (optionally with required reviewers = manual approval gate).

## Cost guardrails

- Set a **budget alert** on the subscription (Cost Management) before the first experiment Run.
- Container Apps scale to zero; **stop PostgreSQL** (`az postgres flexible-server stop`) when idle.
- Model tokens are the dominant cost: use small models for development and per-Run budgets.
