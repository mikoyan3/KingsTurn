# 0003. Host on Azure serverless containers in France Central

- **Status:** Proposed — the owner approves it by creating the resources (see the portal guide)
- **Date:** 2026-12-03 (revised the same day: Static Web Apps → web Container App; Bicep/azd → portal)

## Context

- Subscription: **Azure for Students** (limited yearly credit). A policy restricts deployments to
  `italynorth`, `belgiumcentral`, `denmarkeast`, `francecentral`, `polandcentral`.
- Requirement: serverless, Docker-based, Azure database, Azure-hosted AI models.
- Workload shape: a short-lived HTTP API, plus **long-running Runs** (a single LLM-vs-LLM Game can take
  many minutes; a Tournament hours). That exceeds typical function timeouts.
- Local development must mirror production closely (Docker Compose).
- The owner wants to learn Azure hands-on: resources are created **manually in the Azure portal**,
  following [`docs/guides/azure-portal-setup.md`](../guides/azure-portal-setup.md).

## Decision

```mermaid
flowchart LR
    user([Browser]) -->|HTTPS| web["ca-kingsturn-web<br/>nginx: SPA + /api proxy<br/>external ingress"]
    web -->|/api/*| api["ca-kingsturn-api<br/>FastAPI<br/>internal ingress"]
    api --> db[(psql-kingsturn<br/>PostgreSQL 17)]
    api --> ai[Microsoft Foundry]
    api -.secrets.-> kv[Key Vault]
    gha[GitHub Actions] -->|OIDC| azure{{Azure}}
    ghcr[(GHCR images)] -.pull.-> web & api
```

| Concern | Service | Notes |
| --- | --- | --- |
| Frontend | **Azure Container Apps** — `kingsturn-web` image (nginx) | Serves the built SPA and reverse-proxies `/api` to the API → one origin, no CORS, no API URL baked into the build. Scales to zero. |
| API | **Azure Container Apps** (Consumption, scale to zero), **internal** ingress | Not reachable from the internet; only the web app calls it. Same image as local dev. |
| Long-running Runs | **Container Apps Jobs** (added when Runs exist) | No timeout pressure; scale to zero between Runs. |
| Database | **Azure Database for PostgreSQL Flexible Server** (Burstable B1ms, PG 17) `psql-kingsturn-pol` in **Poland Central** | Same engine as the local container. Stop when idle. B1ms was unavailable to this subscription in France Central and Italy North (`SkuNotAvailable`); larger SKUs rejected on cost, so the database runs in another allowed region (~15–25 ms extra per query). |
| AI models | **Microsoft Foundry** (Foundry resource + project, Global Standard deployments) | Other providers reachable through the same `ModelClient` port. |
| Images | **GitHub Container Registry (GHCR)** | Free; repo is private, so Container Apps pull with a read-only token. |
| Secrets | **Key Vault** (RBAC) + managed identity | No secrets in images, CI or app settings. |
| Observability | **Log Analytics** (created with the Container Apps environment), App Insights later | Free ingestion tier is enough. |
| Provisioning | **Azure portal, by hand**, documented step by step | Learning goal. Exporting to Bicep can be a later ticket. |
| CI → Azure auth | **User-assigned managed identity with a GitHub federated credential** | GitHub Actions log in via OIDC; no stored Azure secrets. |
| Region | **francecentral** | Allowed by policy; offers Container Apps, PostgreSQL Flexible and Foundry. |

## Alternatives considered

| Option | Why not |
| --- | --- |
| Azure Static Web Apps (Free) for the frontend | **Blocked**: only offered in Central US, East US 2, West US 2, West Europe, East Asia — none allowed by the subscription policy (checked 2026-12-03). |
| Container Apps **Express** environment | Faster cold starts and zero setup, but no service discovery, no insecure intra-environment HTTP, no Jobs, no system-assigned identity, no Key Vault references — all needed here. Use a standard *workload profiles* environment. |
| Azure Functions (Python) | Timeout limits fit the API but not Runs; Durable Functions add a second programming model. |
| Cosmos DB (serverless) | Analytical queries across Games/Turns are awkward; heavy local emulator. |
| Azure SQL Database serverless | SQL Server drivers in Python containers add friction; Postgres has an identical local image. |
| AKS | Operationally heavy, not scale-to-zero. |
| Azure Container Registry | Managed-identity pulls are cleaner, but it costs credit. Revisit if GHCR tokens become a burden. |
| Bicep + azd from day one | Faster and repeatable, but skips the hands-on learning the owner wants. |

## Consequences

- Resource providers to register once: `Microsoft.App`, `Microsoft.OperationalInsights`,
  `Microsoft.DBforPostgreSQL`, `Microsoft.CognitiveServices`, `Microsoft.KeyVault`, `Microsoft.ManagedIdentity`.
- A GitHub classic token with `read:packages` must be stored as a Container Apps registry secret and
  rotated before it expires.
- Infrastructure is not reproducible from code until a later export-to-Bicep ticket; the portal guide
  is the source of truth meanwhile and must be kept in sync with what exists.
- Biggest variable cost is model tokens: Runs need budgets and per-Run cost tracking from day one.
