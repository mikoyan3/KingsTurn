# 0003. Host on Azure serverless containers in France Central

- **Status:** Proposed — needs owner approval before any resource is provisioned (costs money)
- **Date:** 2026-12-03

## Context

- Subscription: **Azure for Students** (limited yearly credit). A policy restricts deployments to
  `italynorth`, `belgiumcentral`, `denmarkeast`, `francecentral`, `polandcentral`.
- Requirement: serverless, Docker-based, Azure database, Azure-hosted AI models.
- Workload shape: a short-lived HTTP API, plus **long-running Runs** (a single LLM-vs-LLM Game can take
  many minutes; a Tournament hours). That exceeds typical function timeouts.
- Local development must mirror production closely (Docker Compose).

## Decision

| Concern | Service | Notes |
| --- | --- | --- |
| API | **Azure Container Apps** (Consumption, scale to zero) | Runs the same Docker image as local dev. Monthly free grant covers light use. |
| Long-running Runs | **Container Apps Jobs** (event/manual triggered) | No timeout pressure; scale to zero between Runs. Queue: Azure Storage Queue (cheapest) if needed. |
| Frontend | **Azure Static Web Apps** (Free) | Global CDN, PR preview environments. |
| Database | **Azure Database for PostgreSQL Flexible Server** (Burstable B1ms) | Same engine as the local `postgres` container → no parity gaps. Relational queries suit result analysis. Check the subscription's *Free services* blade for included hours. Can be stopped when idle. |
| AI models | **Microsoft Foundry** (Azure OpenAI + serverless model deployments) | Other providers reachable through the same `ModelClient` port. |
| Images | **GitHub Container Registry (GHCR)** | Free, native to GitHub Actions; saves ~€5/month vs ACR Basic, which matters on student credit. |
| Secrets | **Key Vault** + managed identity | No secrets in images, CI or app settings. |
| Observability | **Log Analytics + Application Insights** (OpenTelemetry) | Free ingestion tier is enough for this scale. |
| IaC | **Bicep + Azure Developer CLI (`azd`)** | Native, no state files. |
| CI → Azure auth | **OIDC federated credentials** | GitHub Actions log in without stored secrets. |
| Region | **francecentral** | Allowed by policy; broadest Foundry model catalogue among allowed regions. |

## Alternatives considered

| Option | Why not |
| --- | --- |
| Azure Functions (Python) | Timeout limits fit the API but not Runs; Durable Functions add a second programming model. Container Apps gives one model for both, and keeps "Docker everywhere". |
| Cosmos DB (serverless) | Truly pay-per-request, but analytical queries (aggregations across Games/Turns) are awkward and the local emulator is heavy. |
| Azure SQL Database serverless | Good free offer, but SQL Server drivers in Python containers add friction; Postgres has better Python tooling and an identical local image. |
| AKS | Operationally heavy and not scale-to-zero. |
| Azure Container Registry | Cleaner managed-identity pulls, but costs credit; revisit if GHCR pulls become a problem. |

## Consequences

- Need resource providers registered: `Microsoft.App`, `Microsoft.DBforPostgreSQL`,
  `Microsoft.CognitiveServices`, `Microsoft.KeyVault`, `Microsoft.OperationalInsights`, `Microsoft.Web`.
- Container Apps must pull from GHCR: either public packages or a read-only token stored in Key Vault.
- Biggest variable cost is model tokens: Runs need budgets and per-Run cost tracking from day one.
- PostgreSQL Flexible Server is not scale-to-zero; stop it when not experimenting.
