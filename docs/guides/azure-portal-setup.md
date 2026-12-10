# Azure portal setup guide

You create every Azure resource for KingsTurn **by hand in the [Azure portal](https://portal.azure.com)** —
the goal is to learn the platform. This guide is the source of truth for what exists in Azure
(architecture and rationale: [ADR-0003](../adr/0003-azure-serverless-hosting.md)).

Each part says **when** to do it. Don't create resources before the project needs them — most cost
money while they exist.

| Part | What | When | Rough cost |
| --- | --- | --- | --- |
| [0](#part-0--foundations) | Credit check, providers, resource group | Any time (free) | €0 |
| [1](#part-1--run-the-app-in-container-apps) | Container Apps (web + API), GHCR access, GitHub → Azure login | When the first real feature is merged | ~€0 at low traffic (monthly free grant, scale to zero) |
| [2](#part-2--database-and-secrets) | Key Vault, PostgreSQL | When the first persistence ticket starts | B1ms ≈ €12–15/month if not covered by free hours; stop it when idle |
| [3](#part-3--ai-models-microsoft-foundry) | Microsoft Foundry + model deployments | When the first model-provider ticket starts | Pay per token |
| [4](#part-4--day-to-day-operations) | Logs, costs, stopping, tearing down | Ongoing | — |
| [5](#part-5--the-migration-job) | Container Apps Job that migrates the database on each release (#46) | Before the next release with a migration — **now** (`0003` is pending) | ~€0 (runs for seconds per release, inside the free grant) |
| [6](#part-6--sign-in-with-microsoft-entra) | Microsoft sign-in on the web app, for named accounts only (#35) | **Now**, before Part 7 | €0 |
| [7](#part-7--the-game-runner-job) | Container Apps Job that plays the queued Games (#35) | After Part 6 | ~€0 for about 200 hours of play a month, plus model tokens |

## Names used throughout

Azure naming convention: `<type prefix>-<workload>-<env>`. Names marked 🌍 must be globally unique —
append your initials, e.g. `pp`.

| Resource | Name |
| --- | --- |
| Resource group | `rg-kingsturn-dev` |
| Container Apps environment | `cae-kingsturn-dev` |
| Log Analytics workspace | `log-kingsturn-dev` |
| API container app | `ca-kingsturn-api` |
| Web container app | `ca-kingsturn-web` |
| Migration job | `caj-kingsturn-migrate` (jobs: lowercase, < 32 chars) |
| Game runner job | `caj-kingsturn-runner` |
| App registration (sign-in) | `kingsturn-web` |
| Deploy identity (GitHub Actions) | `id-kingsturn-github` |
| Key Vault 🌍 | `kv-kingsturn-pp` (3–24 chars) |
| PostgreSQL server 🌍 | `psql-kingsturn-pol` (Poland Central) |
| Microsoft Foundry resource 🌍 | `aif-kingsturn-pp` |
| Foundry project | `proj-kingsturn` |

**Region for everything: France Central — except PostgreSQL, which lives in Poland Central** (B1ms was
unavailable to this subscription in France Central and Italy North, see 2.2). Your subscription only allows five
regions; picking any other one fails with a policy error.

---

## Part 0 — Foundations

### 0.1 Check your credit

Azure for Students has a fixed credit (**$100, expiring 2027-11-30** for this subscription). Search
**Education** in the portal → **Overview**: *Student offer details* shows available credits, days until
expiry and this month's costs; **View cost details** opens the breakdown. Check it weekly while
experiments run. If **Cost Management → Budgets** is available on your subscription, also create a
monthly budget (e.g. $10) with alerts at 50 %, 80 %, 100 %.

The same page lists *Free services* (e.g. 750 B1s VM hours); when a resource below mentions free
hours, check there whether your offer includes it.

### 0.2 Register resource providers

A *resource provider* is the Azure service behind a resource type; a subscription must be registered
for it once. (Creating a resource sometimes registers it automatically, but doing it up front avoids
confusing errors.)

1. Search **Subscriptions** → *Azure for Students* → **Settings → Resource providers**.
2. For each of these, search, select, **Register**: `Microsoft.App`, `Microsoft.OperationalInsights`,
   `Microsoft.ManagedIdentity`, `Microsoft.KeyVault`, `Microsoft.DBforPostgreSQL`, `Microsoft.CognitiveServices`.
3. Wait until each shows **Registered** (refresh; a minute or two).

### 0.3 Create the resource group

A resource group is a folder for resources that share a lifecycle — deleting it deletes everything in it.

1. Search **Resource groups** → **Create**.
2. Subscription *Azure for Students*, name `rg-kingsturn-dev`, region **France Central**.
3. **Tags** tab (optional but useful for cost reports): `project = kingsturn`, `env = dev`.
4. **Review + create → Create**.

---

## Part 1 — Run the app in Container Apps

Architecture: the **web** app is public and serves the React SPA through nginx; nginx forwards `/api/*`
to the **API** app, which is *internal* (unreachable from the internet).

### 1.1 Create a GitHub token so Azure can pull our private images

Our images live in GitHub Container Registry (`ghcr.io`). The repository is public (ADR-0028), but the
image packages are private, so Azure needs a token to pull them.

1. GitHub → your avatar → **Settings → Developer settings → Personal access tokens → Tokens (classic)**
   → **Generate new token (classic)**.
2. Note: `azure-containerapps-ghcr-pull`; Expiration: **90 days** (put a reminder in your calendar);
   scope: **only `read:packages`**.
3. Generate and copy the token — you'll paste it in 1.2. Don't save it anywhere else.

### 1.2 Create the Container Apps environment — standard, **not Express**

> ⚠️ **Express vs standard.** Azure Container Apps has two environment flavours. **Express** (the newer,
> "fastest way" option the portal may steer you to) is *not* suitable for KingsTurn: it has no
> service discovery (the web app can't reach `http://ca-kingsturn-api`), no insecure HTTP between apps,
> no Container Apps Jobs (we need them to play Games), no system-assigned managed identity and
> no Key Vault references. We need a **standard environment with workload profiles**.
>
> Symptom that you got Express: creating the API app fails with
> `ExpressAllowInsecureNotSupported` ("Allow Insecure is not supported … on express environments").

**If an Express environment already exists**, delete it first (it holds no apps yet):
`rg-kingsturn-dev` → tick `cae-kingsturn-dev` → **Delete** → confirm. Keep `log-kingsturn-dev`; you'll reuse it.

**Why the portal wizard can't be used for this step (checked 2026-12-03):** the *Create Container App →
Create new environment* wizard sends a template that doesn't set `environmentMode`, and Azure now
defaults that to **Express** — even when you fill in the *Workload profiles* tab. So the environment is
created in **Cloud Shell**, where the mode can be set explicitly. Cloud Shell is part of the portal and
uses your portal sign-in; everything after this step is done in the portal again.

**Create the standard environment with the Azure CLI**

Use **Cloud Shell** (portal top bar → `>_` → *Bash*; on first use choose *No storage account required*)
or your local terminal after `az login`. The mode values are `Express`, `WorkloadProfiles` and
`ConsumptionOnly` (from `az containerapp env create --help`); we want **`WorkloadProfiles`**.

1. Install/update the Container Apps CLI extension (it's a preview extension; that's expected):
   `az extension add --name containerapp --upgrade --yes`
2. Create the environment, sending logs to the existing workspace.

   Bash / Cloud Shell:

   ```bash
   LAW_ID=$(az monitor log-analytics workspace show -g rg-kingsturn-dev -n log-kingsturn-dev --query customerId -o tsv)
   LAW_KEY=$(az monitor log-analytics workspace get-shared-keys -g rg-kingsturn-dev -n log-kingsturn-dev --query primarySharedKey -o tsv)
   az containerapp env create --resource-group rg-kingsturn-dev --name cae-kingsturn-dev \
     --location francecentral --environment-mode WorkloadProfiles \
     --logs-destination log-analytics --logs-workspace-id "$LAW_ID" --logs-workspace-key "$LAW_KEY"
   ```

   Windows PowerShell:

   ```powershell
   $LAW_ID = az monitor log-analytics workspace show -g rg-kingsturn-dev -n log-kingsturn-dev --query customerId -o tsv
   $LAW_KEY = az monitor log-analytics workspace get-shared-keys -g rg-kingsturn-dev -n log-kingsturn-dev --query primarySharedKey -o tsv
   az containerapp env create --resource-group rg-kingsturn-dev --name cae-kingsturn-dev --location francecentral --environment-mode WorkloadProfiles --logs-destination log-analytics --logs-workspace-id $LAW_ID --logs-workspace-key $LAW_KEY
   ```

   This takes a few minutes and ends with JSON containing `"provisioningState": "Succeeded"`.

**Verify before continuing** (ask Claude to check, or run in Cloud Shell): the environment must *not*
report `environmentMode: Express`:

```bash
az rest --method get --url "https://management.azure.com$(az containerapp env show -g rg-kingsturn-dev -n cae-kingsturn-dev --query id -o tsv)?api-version=2026-07-01" --query properties.environmentMode
```

(`null` or anything other than `"Express"` is correct. Older API versions don't show this field at all.)

### 1.3 Create the API container app

1. **Container Apps → Create → Container App**. **Basics**: resource group `rg-kingsturn-dev`, name
   `ca-kingsturn-api`, deployment source **Container image**, region **France Central**, Container Apps
   environment: select the **existing** `cae-kingsturn-dev` (do *not* click *Create new*).

2. **Container**
   - Untick **Use quickstart image**.
   - Name `api`. Image source: **Docker Hub or other registries**. Image type: **Private**.
   - Registry login server `ghcr.io`, user name `mikoyan3`, password: the token from 1.1.
   - Image and tag: `mikoyan3/kingsturn-api:latest`. (On a fresh setup `latest` does not exist before the
     first deploy: use `sha-<commit>` from the newest CD run's summary, here and in 1.4.)
   - Workload profile: **Consumption**. CPU and memory: **0.25 CPU cores, 0.5 Gi memory**.
   - Environment variables → Add: `KINGSTURN_ENVIRONMENT` = `production`.
3. **Ingress**
   - Ingress: **Enabled**. Ingress traffic: **Limited to Container Apps Environment** (internal).
   - Ingress type **HTTP**, target port **8000**.
   - **Insecure connections: Allowed** — the web app calls the API over plain HTTP *inside* the
     environment; traffic never leaves Azure's private network. (Without this, the API answers with a
     redirect to HTTPS that nginx would pass to the browser.)
4. **Review + create → Create** (takes a few minutes).
5. After deployment, open the app:
   - **Application → Scale**: Min replicas **0**, Max replicas **1** → Save. (0 = scale to zero when idle.)
   - **Application → Containers → Edit and deploy → api → Health probes**: enable a **Liveness** and a
     **Readiness** probe, transport HTTP, path `/api/health`, port `8000` → Save → Create.

### 1.4 Create the web container app

1. **Container Apps → Create → Container App**: name `ca-kingsturn-web`, same resource group,
   region France Central, environment: select the existing **`cae-kingsturn-dev`**.
2. **Container**: same as 1.3 (private, `ghcr.io`, `mikoyan3`, token) but image
   `mikoyan3/kingsturn-web:latest`, 0.25 CPU / 0.5 Gi, and environment variable
   `API_UPSTREAM` = `http://ca-kingsturn-api` (the API's name *is* its address inside the environment).
3. **Ingress**: Enabled, **Accepting traffic from anywhere**, HTTP, target port **8080**.
   Leave insecure connections **off** (browsers get HTTPS).
4. **Review + create → Create**. Then set **Scale** to min 0 / max 1 as above.
5. **Check it works**: Overview → **Application Url** → the page should say
   *"API online — v0.1.0 (production)"*. The first request after idle takes a few seconds (cold start
   from zero replicas).

### 1.5 Let GitHub Actions deploy (OIDC, no secrets)

GitHub Actions will log in to Azure as a **user-assigned managed identity** that trusts tokens issued
for *this repository's `production` environment* — no password is stored anywhere.

1. Search **Managed Identities** → **Create**: resource group `rg-kingsturn-dev`, region France Central,
   name `id-kingsturn-github` → Create.
2. Open it → **Settings → Federated credentials → Add credential**:
   - Scenario: **GitHub Actions deploying Azure resources**.
   - Organization `mikoyan3`, Repository `KingsTurn`, Entity **Environment**, Environment `production`.
   - Name `github-kingsturn-production` → Add.
3. Give it permission to update the container apps: open **`rg-kingsturn-dev` → Access control (IAM)
   → Add → Add role assignment** → role **Container Apps Contributor** → Members: **Managed identity**
   → select `id-kingsturn-github` → Review + assign.
4. Note from the identity's **Overview**: *Client ID*; from **Subscriptions**: *Subscription ID*; from
   **Microsoft Entra ID → Overview**: *Tenant ID*.
5. In GitHub, repository **Settings**:
   - **Environments → New environment** `production`, limited to the branch `main` and with you as required
     reviewer ([settings](development-workflow.md#the-production-environment)).
   - **Secrets and variables → Actions → Variables → New repository variable**, one per row:

     | Variable | Value |
     | --- | --- |
     | `AZURE_CLIENT_ID` | identity Client ID |
     | `AZURE_TENANT_ID` | tenant ID |
     | `AZURE_SUBSCRIPTION_ID` | subscription ID |
     | `AZURE_RESOURCE_GROUP` | `rg-kingsturn-dev` |
     | `AZURE_API_APP_NAME` | `ca-kingsturn-api` |
     | `AZURE_WEB_APP_NAME` | `ca-kingsturn-web` |
     | `AZURE_DEPLOY_ENABLED` | `true` |

     (These are identifiers, not secrets. Claude can set them with `gh` if you prefer — just ask.)
6. Test: GitHub → **Actions → CD** → the newest run → **Re-run all jobs**. The *Deploy to Azure Container Apps* job
   should go green, and each app gets a new **revision** (*Application → Revisions and replicas*).
   If it fails with *AuthorizationFailed*, the role assignment in step 3 hasn't propagated yet (wait
   5 minutes) or needs the broader **Contributor** role.

---

## Part 2 — Database and secrets

### 2.1 Key Vault

1. Search **Key vaults** → **Create**: resource group, name `kv-kingsturn-pp` 🌍, region France Central,
   pricing tier **Standard**. Soft-delete stays on (90 days); purge protection **off** (so a dev vault
   can really be deleted).
2. **Access configuration**: **Azure role-based access control** (the default).
3. Review + create. Then **Access control (IAM) → Add role assignment → Key Vault Secrets Officer** →
   assign to **yourself** — without it you can't create secrets even though you own the subscription.

### 2.2 PostgreSQL Flexible Server

1. Search **Azure Database for PostgreSQL flexible servers** → **Create**.
2. **Basics**: resource group `rg-kingsturn-dev`, server name `psql-kingsturn-pol` 🌍, region
   **Poland Central**, PostgreSQL version **17** (matches our Docker image), workload type **Development**.

   > Why Poland Central: on 2026-12-03 creating B1ms failed with `SkuNotAvailable` ("Specified SKU is
   > not supported in this region") in **France Central** and again in **Italy North**, with correct
   > settings, although the SKU catalogue and quotas (8 Burstable cores per region) allow it — Microsoft
   > documents this as regional capacity. Poland Central accepted it. Larger sizes were rejected on cost.
   > A resource group can hold resources from several regions, so the server still goes in
   > `rg-kingsturn-dev`. Cost of the split: ~15–25 ms extra per query and cents of inter-region traffic.
   > Other fallbacks: Belgium Central, Denmark East, or request access via *Help + support → Service and
   > subscription limits (quotas) → Azure Database for PostgreSQL Flexible Server → Region access*.
   >
   > Watch the cost panel on *Compute + storage*: with **Production** workload type the portal pre-fills
   > General Purpose + high availability + 128 GiB Premium SSD v2 (≈ USD 650/month). Burstable requires
   > storage type **Premium SSD** (not v2); the correct total is ≈ USD 15–20/month.
   - **Configure server**: tier **Burstable**, size **Standard_B1ms**, storage **32 GiB**, storage
     autogrow **off**, backup retention **7 days**, backup redundancy **locally redundant** → Save.
   - High availability: **Disabled**.
   - Authentication: **PostgreSQL authentication only** (Entra ID login can be added later).
     Admin user `kingsturnadmin`; generate a strong password and keep it for step 2.3.
3. **Networking**: **Public access (allowed IP addresses)**
   - Tick **Allow public access from any Azure service within Azure to this server** (Container Apps
     without a VNet need this). Trade-off: any Azure-hosted client can *attempt* a connection; the
     password + TLS still protect it. A VNet is the stricter, costlier alternative.
   - **Add current client IP address** so you can connect from your PC (e.g. with pgAdmin / Azure Data Studio).
4. Review + create (5–10 minutes).
5. Open the server → **Settings → Databases → Add** → `kingsturn`.
6. Check **Subscriptions → Azure for Students → Free services** (or *Cost Management*) for whether
   B1ms hours are included on your subscription.

### 2.3 Store the connection string and wire it into the API

1. Key Vault → **Objects → Secrets → Generate/Import**: name `database-url`, value
   `postgresql+psycopg://kingsturnadmin:<password>@psql-kingsturn-pol.postgres.database.azure.com:5432/kingsturn?sslmode=require`.
2. `ca-kingsturn-api` → **Security → Identity → System assigned → On** → Save. (The app now has its own
   Entra identity.)
3. Key Vault → **Access control (IAM) → Add role assignment → Key Vault Secrets User** → Members:
   **Managed identity → Container App → ca-kingsturn-api**.
4. `ca-kingsturn-api` → **Security → Secrets → Add**: name `database-url`, type **Key Vault reference**,
   URL = the secret's identifier (Key Vault → secret → *Secret Identifier*, without the version part),
   identity **System assigned**.
5. **Containers → Edit and deploy → api → Environment variables → Add**: `KINGSTURN_DATABASE_URL`,
   source **Reference a secret**, value `database-url` → Save → Create (new revision).

> **Migrations in Azure** are applied by CD through the migration job
> ([Part 5](#part-5--the-migration-job), ADR-0018) before each rollout.
> `GET /api/health/database` shows `schema_up_to_date: false` when the database is behind.

---

## Part 3 — AI models (Microsoft Foundry)

Which models we deploy is decided in planning; the steps are the same for each.

1. Portal: search **Microsoft Foundry** → **Create** (a *Foundry resource*): resource group,
   name `aif-kingsturn-pp` 🌍, region **France Central**, default project name `proj-kingsturn` → Create.
2. Open **[ai.azure.com](https://ai.azure.com)** (Foundry portal), select project `proj-kingsturn`.
   - If it says **"You don't have permission to build agents in this project"**, click
     **Assign me the Foundry User role**. Being subscription *Owner* only covers managing resources
     (control plane); using models and agents inside a project (data plane) needs this separate role.
     Wait 2–5 minutes for it to propagate, then reload the page.
3. **Build → Catalog → Model catalog** → choose a model → **Deploy → Default settings**
   (deployment type **Global Standard** — runs wherever capacity exists, billed per token, broadest availability).
   Note the **deployment name** — the code uses it as the model identifier.
4. From the project overview note the **endpoint**. Keys are *not* needed in Azure: instead grant the
   API's identity access — Foundry resource → **Access control (IAM) → Add role assignment →
   Azure AI User** (or **Cognitive Services OpenAI User** for Azure OpenAI models only) → Managed
   identity → `ca-kingsturn-api`.
5. Things to watch on a student subscription:
   - **Quota**: Foundry portal → *Quota* shows tokens-per-minute per model; new subscriptions get low limits.
   - **Partner models** (Llama, Mistral, …) may require an Azure Marketplace subscription, which student
     subscriptions can't always purchase. *Sold by Azure* models (e.g. Azure OpenAI) don't need it.
   - Put a **cheap model** in front of every development workflow; save expensive models for Experiments.

### 3.1 Further deployments and model access (Azure CLI)

The owner built the first deployment by hand, so repeats use the CLI (ADR-0011). Done 2026-12-03 for
the lineup (#15):

```bash
# Available versions and retirement dates for this resource
az cognitiveservices account list-models -n aif-kingsturn-pp -g rg-kingsturn-dev \n  --query "[?name=='Phi-4'].{ver:version, fmt:format, retires:deprecation.inference}" -o table

# One deployment (Global Standard, capacity = thousands of tokens per minute, within quota)
az cognitiveservices account deployment create -n aif-kingsturn-pp -g rg-kingsturn-dev \n  --deployment-name gpt-oss-120b --model-name gpt-oss-120b --model-version 1 \n  --model-format OpenAI-OSS --sku-name GlobalStandard --sku-capacity 1000
# Same for: Phi-4 (v7, Microsoft, 20), Phi-4-reasoning (v1, Microsoft, 20),
#           Llama-3.3-70B-Instruct (v9, Meta, 20)

# Let your own account call the models (Owner only manages the resource)
az role assignment create --assignee-object-id "$(az ad signed-in-user show --query id -o tsv)" \
  --assignee-principal-type User --role "Cognitive Services OpenAI User" \
  --scope "$(az cognitiveservices account show -n aif-kingsturn-pp -g rg-kingsturn-dev --query id -o tsv)"
```

- **o4-mini could not be deployed**: `ServiceModelDeprecated`; Azure retired it on 2026-11-19.
- **Endpoint**: KingsTurn calls `https://aif-kingsturn-pp.services.ai.azure.com/openai/v1/chat/completions`
  for every Model (deployment name in the `model` field). With the role above, the same path on the
  `openai.azure.com` host was still refused (`PermissionDenied`), while `services.ai.azure.com` works for
  OpenAI and partner Models alike. Set `KINGSTURN_FOUNDRY_ENDPOINT` to the `services.ai.azure.com` URL.
- Check access any time (spends about $0.001): `cd backend; uv run python -m kingsturn.adapters.providers.check`.

---

## Part 4 — Day-to-day operations

| Task | Where |
| --- | --- |
| Live logs of an app | Container app → **Monitoring → Log stream** |
| Query logs | Container app → **Monitoring → Logs** (KQL, e.g. `ContainerAppConsoleLogs_CL \| take 50`) |
| Which revision is live | Container app → **Application → Revisions and replicas** |
| Stop the database when not experimenting | PostgreSQL server → **Overview → Stop** (it auto-starts after 7 days) |
| Costs so far | **Cost Management → Cost analysis**, scope `rg-kingsturn-dev`, group by *Resource* |
| Rotate the GHCR token | New token (1.1) → each container app **and both jobs** → **Settings → Registries** → edit password |
| Migrate the database by hand | `caj-kingsturn-migrate` → **Overview → Run now** (safe to repeat: migrating and seeding are idempotent) |
| Did a migration run, and what did it print? | `caj-kingsturn-migrate` → **Monitoring → Execution history** → an execution → **Console logs** |
| Delete *everything* | `rg-kingsturn-dev` → **Delete resource group** — irreversible; Key Vault stays soft-deleted for 90 days |

---

## Part 5 — The migration job

**What and why (#46).** Every release can add a database migration. The API must never start on a
schema that is older than its code, and nobody should have to remember to migrate by hand. A
**Container Apps Job** is a container that runs to completion instead of serving traffic: CD starts it
on the new image *before* rolling out the new API, waits for it to succeed, and only then updates the
API. The job runs the same command the local `migrate` Compose service runs:
`python -m kingsturn.adapters.persistence.migrations` (migrate to the newest revision, then seed the
Slice 1 configuration; both are idempotent, so running it twice is harmless).

This is the first job in the project, so you build it by hand (ADR-0011). The Game runner job
([Part 7](#part-7--the-game-runner-job)) is the second, and the first event-driven one.

**Before you start:** Parts 1 and 2 are done — the environment `cae-kingsturn-dev`, the GHCR token from
1.1, and the Key Vault secret `database-url` from 2.3 all exist.

### 5.1 Create the job

1. Search **Container App Jobs** → **Create**.
2. **Basics**
   - Resource group `rg-kingsturn-dev`, container job name `caj-kingsturn-migrate`, region **France
     Central**.
   - Container Apps environment: select the **existing** `cae-kingsturn-dev` (do *not* click
     *Create new*).
   - **Job details → Trigger type: Manual.** (*Scheduled* would run it on a timer; *Event-driven* on a
     queue. We want it run on demand, by CD.)
   - **Replica timeout: 600** seconds. A migration takes seconds; ten minutes is a generous ceiling that
     still fails a stuck run instead of letting it hang the deploy for the default 30 minutes.
   - **Replica retry limit: 0.** A failed migration should fail the deploy loudly, not be retried
     blindly — a half-applied migration needs a human look.
   - Parallelism **1**, replica completion count **1** (one container, one run). Leave the defaults if
     these fields don't appear on this tab; you can check them later under **Settings → Configuration**.
3. **Container**
   - Untick **Use quickstart image** if it is shown.
   - Name `migrate`. Image source **Docker Hub or other registries**, image type **Private**.
   - Registry login server `ghcr.io`, user name `mikoyan3`, password: the GHCR token from 1.1.
   - Image and tag: `mikoyan3/kingsturn-api:latest` — the **API image**; the migration code ships in
     it. CD will pin each run to the release's exact image (its digest).
   - **Command override:** `python`
   - **Arguments override:** `-m, kingsturn.adapters.persistence.migrations` (the portal takes
     arguments comma-separated).
   - Workload profile **Consumption**, CPU and memory **0.25 CPU cores, 0.5 Gi memory**.
   - Environment variables: add only `KINGSTURN_ENVIRONMENT` = `production` for now. The database
     URL comes in 5.2: it needs the job's identity, which only exists once the job does.
4. **Review + create → Create** (a minute or two).

### 5.2 Give the job the database connection string

Same pattern as the API in 2.3: the job gets its own identity, the identity may read the one Key Vault
secret, and the job references that secret.

1. Open `caj-kingsturn-migrate` → **Settings → Identity** (in some portal versions under
   **Security**) → **System assigned → Status On** → Save → confirm **Yes**.
2. Key Vault `kv-kingsturn-pp` → **Access control (IAM) → Add → Add role assignment** → role **Key Vault
   Secrets User** → Members: **Managed identity** → *Container App Job* → `caj-kingsturn-migrate` →
   Review + assign. Wait a minute for it to propagate.
3. Back on the job → **Settings → Secrets → Add** (the portal may already have created a secret with a
   generated name such as `cappjob-caj-kingsturn-migrate`; either name works as long as step 4 points
   at it): name `database-url`, type **Key Vault reference**,
   Key Vault secret URL = the secret's identifier **without the version** (Key Vault → Secrets →
   `database-url` → copy *Secret Identifier* and cut the last `/<32 hex characters>`), identity
   **System assigned** → Add.

   > If saving fails with *unable to fetch the Key Vault reference*, the role assignment hasn't
   > propagated yet — wait 5 minutes and save again.
4. **Settings → Containers → Edit** (on the `migrate` container) → **Environment variables → Add**:
   `KINGSTURN_DATABASE_URL`, source **Reference a secret**, value `database-url` → Save.

### 5.3 Run it once by hand

This both tests the job and applies the migration that is waiting today (`0003`, from #56).

1. Job → **Overview → Run now**.
2. **Monitoring → Execution history**: the execution goes *Running* → **Succeeded** within a minute.
   Open it → **Console logs** (may take a minute or two to appear in Log Analytics) and look for
   `Database schema is at the newest migration.` and `Seeded configuration is present.`
3. Check from your browser that the API agrees:
   `https://<web app URL>/api/health/database` should answer
   `{"status": "ok", "schema_up_to_date": true}`. (The API itself has internal ingress; the web app
   proxies `/api` to it.)

**If the execution fails:** read **Console logs** first — they can take **a few minutes** to reach
Log Analytics, while **System logs** (image pull, secret sync, exit code) arrive at once.

| Symptom (Console logs) | Cause | Fix |
| --- | --- | --- |
| `failed to resolve host 'psql-…'` | The Key Vault secret names the wrong server | Fix the host in the secret (see *Changing the secret* below); it must be the server's real name, `psql-kingsturn-pol` |
| `KINGSTURN_DATABASE_URL is not set` | Step 5.2.4 missing or not saved | Add the env var again; check it under *Containers* |
| `connection ... timeout expired` or `connection refused` | Database stopped, or firewall | PostgreSQL → **Overview**: *Start* it if stopped; **Networking** → *Allow public access from any Azure service* must be ticked (2.2) |
| `password authentication failed` | Wrong secret value | Fix the Key Vault secret (2.3.1); the job reads it at the next run |
| Image pull error, no logs | Registry credentials | Job → **Settings → Registries**: user `mikoyan3`, a valid GHCR token |
| Same error again right after you fixed the secret | The job still holds the old secret value (cached) | See *Changing the secret* below |
| `No module named ...` or `python: can't open file` | Command/arguments split wrong | **Settings → Containers → Edit**: command `python`, arguments exactly two items: `-m` and `kingsturn.adapters.persistence.migrations` |

**Changing the secret.** Key Vault keeps versions; a new value is a **New version** of `database-url`.
Container Apps caches Key Vault values and refreshes a *versionless* reference only about every 30
minutes. To use the new value at once, open the app or job → **Secrets → `database-url` → Edit →
Save** (no change needed): that forces a refresh. A reference that ends in a version
(`…/database-url/<32 hex>`) never follows new versions — make it versionless while you are there.

> **What actually happened on 2026-12-04** (kept as a lesson): the first run failed because the
> PostgreSQL server was stopped; the next two because the secret, written before the server moved to
> Poland Central, still named `psql-kingsturn-pp`, which does not exist — the API had been unable to
> reach the database all along, which nobody noticed because nothing logged it. The structured
> logging from #47 showed the cause in one query: the API's *Database health check failed* line with
> the resolver error. The API's secret reference was also pinned to the old version.

### 5.4 Let CD run the job

The deploy identity `id-kingsturn-github` holds **Container Apps Contributor**, which covers container
apps but **not jobs**. CD needs to change the job's image and start it, which is the **Container Apps
Jobs Contributor** role. Grant it on **this job only**, not the resource group:

1. `caj-kingsturn-migrate` → **Access control (IAM) → Add → Add role assignment** → role **Container
   Apps Jobs Contributor** → Members: **Managed identity** → *User-assigned managed identity* →
   `id-kingsturn-github` → Review + assign.

   > **Why only this job:** whoever may start a job can, by overriding its command, read the job's
   > secrets — here the database URL. The deploy identity can already deploy the API, which holds the
   > same secret, so this adds no new exposure *as long as the scope is this job*. Granting it on the
   > resource group would also cover every future job (e.g. the Game runner with its model keys).
2. GitHub → repository **Settings → Secrets and variables → Actions → Variables → New repository
   variable**: `AZURE_MIGRATE_JOB_NAME` = `caj-kingsturn-migrate`. (An identifier, not a secret;
   Claude can set it with `gh` if you prefer.)
3. Add the job to the **Inventory** table at the end of this guide.

   *Done 2026-12-04 by Claude with the CLI, at the owner's request* (Git Bash needs
   `MSYS_NO_PATHCONV=1`, or it rewrites the `/subscriptions/…` scope into a Windows path):

   ```bash
   JOB_ID=$(az containerapp job show -n caj-kingsturn-migrate -g rg-kingsturn-dev --query id -o tsv)
   PRINCIPAL=$(az identity show -n id-kingsturn-github -g rg-kingsturn-dev --query principalId -o tsv)
   az role assignment create --assignee-object-id "$PRINCIPAL" --assignee-principal-type ServicePrincipal \
     --role "Container Apps Jobs Contributor" --scope "$JOB_ID"
   gh variable set AZURE_MIGRATE_JOB_NAME --body caj-kingsturn-migrate
   ```
4. CD now uses the job on every release (#46): see the [deployment guide](deployment.md#how-a-deploy-works).

---

## Part 6 — Sign-in with Microsoft Entra

**What and why (#35, ADR-0013).** Anyone who finds the web app's address can open it today. Once Games
can be played from it (Part 7), that person could spend the credit. Container Apps can put a Microsoft
sign-in in front of an app without any code in the app. **Finish this part before you start Part 7.**

**Signing in is not enough on its own.** Your subscription lives in the faculty's tenant, so by default
*every ETF account* could sign in. Two locks limit it to the people you name:

| Lock | Where | Who is stopped |
| --- | --- | --- |
| Allow-list of accounts | The web app's sign-in settings (6.2) | Anyone not listed gets **403**, after signing in |
| Assignment required | The app's entry in Entra (6.4) | Anyone not assigned is refused by Microsoft, before reaching the app |

Do the steps in this order. Once assignment is required, people can no longer approve the app's
permissions for themselves (Entra then wants a tenant administrator, which you are not), so you sign in
and approve *before* you turn it on.

**Cost:** €0. **Time:** about 20 minutes. Do 6.1 to 6.3 in one sitting and merge nothing meanwhile:
between 6.1 and 6.2 the release check cannot reach the app.

### 6.1 Turn on sign-in

1. `ca-kingsturn-web` → **Security → Authentication → Add identity provider** → **Microsoft**.
   (The *web* app. The API has no public address, so it needs no sign-in of its own.)
2. App registration: **Create new app registration**, name `kingsturn-web`, supported account types
   **Current tenant – Single tenant**.
3. Client secret expiration: the longest that covers your thesis defence. Put the date in your calendar:
   when the secret expires, nobody can sign in.
4. Container App authentication settings:
   - Restrict access: **Require authentication**.
   - Unauthenticated requests: **HTTP 302 Found redirect: recommended for websites**, to Microsoft.
5. If the page offers **Additional checks**, leave them as they are. 6.2 sets the one we need.
6. **Permissions** tab: leave `User.Read`. **Add**.

### 6.2 Allow only your account, and keep the release check working

Two settings are not on the portal page, so they are set through Azure's management API. The allow-list
holds account **object IDs**. The second setting leaves one address open, `/api/health/database`, which
every release polls. It answers only whether the database is up and its schema current.

In PowerShell, signed in with `az login`:

```powershell
$app = az containerapp show -n ca-kingsturn-web -g rg-kingsturn-dev --query id -o tsv
$url = "https://management.azure.com$app/authConfigs/current?api-version=2026-07-01"
$auth = az rest --method get --url $url | ConvertFrom-Json
$allowed = @(az ad signed-in-user show --query id -o tsv)

$entra = $auth.properties.identityProviders.azureActiveDirectory
if (-not $entra.validation) { $entra | Add-Member -Force validation ([pscustomobject]@{}) }
if (-not $entra.validation.defaultAuthorizationPolicy) {
  $entra.validation | Add-Member -Force defaultAuthorizationPolicy ([pscustomobject]@{})
}
$entra.validation.defaultAuthorizationPolicy | Add-Member -Force allowedPrincipals @{ identities = $allowed }
$auth.properties.globalValidation | Add-Member -Force excludedPaths @("/api/health/database")

@{ properties = $auth.properties } | ConvertTo-Json -Depth 20 | Set-Content -Encoding ascii auth.json
az rest --method put --url $url --body "@auth.json"
Remove-Item auth.json
```

The answer should show your object ID under `allowedPrincipals.identities` and the path under
`excludedPaths`.

> Write the path exactly like that. A wildcard (`/api/health/*`) could open more than the health check.

### 6.3 Check it

1. Open the web app's address in a **private window**: Microsoft's sign-in page appears. Sign in. The
   first time, Microsoft asks you to approve the app's permissions: **Accept**. KingsTurn opens.
2. From the repository root, in **Git Bash**:

   ```bash
   scripts/deploy/check-sign-in.sh https://<web app address>
   curl https://<web app address>/api/health/database
   ```

   The first ends with *Anonymous visitors are refused.* The second still answers
   `{"status":"ok","schema_up_to_date":true}` (start PostgreSQL if it is stopped).

| Symptom | Cause | Fix |
| --- | --- | --- |
| *Need admin approval* when you sign in | The tenant does not let you approve the app, or 6.4 was done first | Set *Assignment required* back to **No** and sign in again. If it stays, stop here and tell Claude: the app registration then needs a tenant of your own |
| **403** after signing in | Your object ID is not in the allow-list | Run 6.2 again, with `az login` as the account you sign in with |
| `AADSTS50011` (redirect URI mismatch) | The app's address changed | Entra → *App registrations* → `kingsturn-web` → **Authentication**: the URI is `https://<web app address>/.auth/login/aad/callback` |
| The health check redirects or answers 401 | `excludedPaths` is missing | Run 6.2 again |
| `check-sign-in.sh` reports a path that answered 200 | The open path matches more than itself | Remove `excludedPaths` at once (set it to `@()` in 6.2) and tell Claude |

### 6.4 Require assignment in Entra

1. [entra.microsoft.com](https://entra.microsoft.com) → **Entra ID → Enterprise apps → All
   applications** → `kingsturn-web`. (Clear the *Application type* filter if it is not listed.)
2. **Manage → Users and groups → Add user/group** → yourself → **Assign**.
3. **Manage → Properties → Assignment required? → Yes** → Save.
4. Check again in a new private window: you still get in. Then ask someone else with an ETF account
   to try: Microsoft refuses them (`AADSTS50105`). That is the "non-invited account is refused" check.

### 6.5 Let CD check it on every release

```powershell
gh variable set AZURE_SIGN_IN_ENABLED --body true
```

From now on a release fails if the app ever answers an anonymous visitor. Add the app registration to
the **Inventory** at the end of this guide, with the date its secret expires.

### 6.6 Invite someone (e.g. the mentor)

1. If they have no ETF account: Entra → **Users → New user → Invite external user**.
2. Copy their **Object ID** from their page in Entra → **Users**.
3. Run 6.2 with both accounts. Replace the `$allowed = …` line with:

   ```powershell
   $allowed = @((az ad signed-in-user show --query id -o tsv), "<their object ID>")
   ```
4. Assign them as in 6.4, step 2.
5. If they get *Need admin approval*, set *Assignment required* to **No**, let them sign in once and
   accept, and set it back to **Yes**. The allow-list keeps everybody else out meanwhile.

To remove someone, undo steps 3 and 4.

> **For developers.** The sign-in adds `X-MS-CLIENT-PRINCIPAL*` headers to each request. KingsTurn never
> reads them, and must not use them to decide who may do what: inside the environment anything can call
> the API directly and send any header it likes.

---

## Part 7 — The Game runner job

**What and why (#35, [ADR-0034](../adr/0034-the-game-runner-job-plays-one-game-per-execution.md)).** The
API scales to zero shortly after the last request, so it cannot play a Game that takes an hour. A second
Container Apps Job plays them. The migration job is started by CD; this one is **event-driven**: every 30
seconds Azure asks the database whether a runner is wanted, and starts one if so. It plays one Game, has
Stockfish evaluate it, and exits. With nothing queued, nothing runs.

The job does not migrate the database. The migration job from Part 5 already does, on every release.

**Cost.** Azure's free monthly grant (180,000 vCPU-seconds) is about **200 hours** of a job this size,
shared with the web app and the API. Beyond it, expect roughly $0.03 per hour of play (check the current
price). **Model tokens cost extra** and are limited by the Spending caps: $10 per Experiment, $60 in all.

**Before you start:** Part 6 is finished. The release with #35 is deployed (GitHub → *Actions → CD* is
green), because it adds the `game_runner_demand` view and lets the API read the new form of the
connection string. PostgreSQL is running.

### 7.1 Make the connection string readable for Azure's scaler

The scaler understands `postgresql://…` but not `postgresql+psycopg://…`. KingsTurn now accepts both.

1. Key Vault `kv-kingsturn-pp` → **Secrets → `database-url`** → open the current version → **Show secret
   value** → copy it.
2. **New version**: the same value with `postgresql+psycopg://` changed to `postgresql://`. Nothing else
   changes. → **Create**.
3. Refresh it where it is used: `ca-kingsturn-api`, then `caj-kingsturn-migrate` → **Secrets →
   `database-url` → Edit → Save**.
4. Check: `https://<web app address>/api/health/database` still answers `ok`.

> If the password contains `@`, `:`, `/`, `#` or `%`, it must already be percent-encoded in the secret.
> Keep it exactly as it is.

### 7.2 Tell the API to leave the Games to the job

`ca-kingsturn-api` → **Containers → Edit and deploy** → `api` → **Environment variables → Add**:

| Name | Value | Why |
| --- | --- | --- |
| `KINGSTURN_GAME_WORKER_ENABLED` | `false` | The API only queues Games |
| `KINGSTURN_FOUNDRY_ENDPOINT` | `https://aif-kingsturn-pp.services.ai.azure.com` | Without it the API refuses to queue Games (503) |

**Save → Create**. The API needs no role on Foundry: it never calls a Model.

> The global Spending cap is $60 unless `KINGSTURN_GLOBAL_SPENDING_CAP_USD` says otherwise. If you change
> it, set the **same value on the API and on the job**: the API shows the cap, the job enforces it.

### 7.3 Create the job

> **Never create or save this job without its scale rule (7.5).** Azure accepts it, then tries for 20
> minutes, refuses every change meanwhile (`ContainerAppsJobOperationInProgress`) and ends as *Failed*.
> The system log says `spec.triggers: Required value`. Such a job stays damaged: with the rule added later
> it played a Game, but every further update hung for 20 minutes, which would have blocked CD. **Delete it
> and create it again.**
>
> The rule needs the `database-url` secret, and a Key Vault reference needs the job's identity, which
> exists only once the job does. So create the job with the connection string as a **plain secret**, and
> replace it with the Key Vault reference in 7.4.
>
> *Done 2026-12-10 by Claude with the CLI, at the owner's request:* one `az rest --method put` with all
> values of 7.3 to 7.5 (ready in 20 seconds), the roles of 7.4 and 7.7 with `az role assignment create`,
> then:
>
> ```bash
> az containerapp job secret set -n caj-kingsturn-runner -g rg-kingsturn-dev --secrets \
>   "database-url=keyvaultref:https://kv-kingsturn-pp.vault.azure.net/secrets/database-url,identityref:system"
> ```

Search **Container App Jobs** → **Create**. Portal labels move around; the values are what matters.

1. **Basics**: `rg-kingsturn-dev`, name `caj-kingsturn-runner`, **France Central**, the existing
   environment `cae-kingsturn-dev`.
   - **Trigger type: Event-driven.**
   - Min executions **0**, max executions **1**, polling interval **30** seconds. Max 1 is what makes
     Games play one at a time.
   - **Replica timeout: 21600** seconds (6 hours). It limits *one Game*. A Game that is cut off is closed
     as aborted by the next execution.
   - **Replica retry limit: 0.** The next poll starts a new execution anyway.
   - Parallelism **1**, replica completion count **1**.
   - Enter the scale rule from 7.5 here already.
2. **Container**: as in 5.1 (private, `ghcr.io`, `mikoyan3`, the GHCR token), with
   - Name `runner`, image and tag `mikoyan3/kingsturn-api:latest`.
   - **Command override:** `python`. **Arguments override:** `-m, kingsturn.runner`.
   - **Consumption**, **0.25 CPU cores, 0.5 Gi memory**.
   - Environment variables: `KINGSTURN_ENVIRONMENT` = `production` and `KINGSTURN_FOUNDRY_ENDPOINT` =
     `https://aif-kingsturn-pp.services.ai.azure.com`.
3. **Review + create → Create**.

### 7.4 Give it the database and the Models

1. Job → **Identity → System assigned → On** → Save.
2. Key Vault → **Access control (IAM)** → **Key Vault Secrets User** → `caj-kingsturn-runner` (as in 5.2).
3. Foundry resource `aif-kingsturn-pp` → **Access control (IAM) → Add role assignment** → **Cognitive
   Services OpenAI User** → Managed identity → *Container App Job* → `caj-kingsturn-runner`.
4. Wait five minutes for the roles. Job → **Secrets → `database-url` → Edit**: change it from the plain
   value to a **Key Vault reference**, the versionless URL, identity **System assigned** (as in 5.2).
5. Job → **Containers → Edit** → `runner` → **Environment variables**: `KINGSTURN_DATABASE_URL`,
   **Reference a secret**, `database-url` → Save, if it is not there yet.

### 7.5 Tell Azure when to start it

Job → **Event-driven scaling** (or *Scale*) → **Add** a scale rule:

| Field | Value |
| --- | --- |
| Rule name | `queued-games` |
| Type | **Custom** |
| Custom rule type | `postgresql` |
| Metadata `query` | `SELECT wanted FROM game_runner_demand` |
| Metadata `targetQueryValue` | `1` |
| Authentication | secret `database-url`, trigger parameter `connection` |

The rule for *when* a runner is wanted is in the database view, not here, so it changes with a release
and never in the portal.

**If the portal will not take these values**, the same rule with the CLI (Git Bash):

```bash
az containerapp job update -n caj-kingsturn-runner -g rg-kingsturn-dev \
  --min-executions 0 --max-executions 1 --polling-interval 30 \
  --scale-rule-name queued-games --scale-rule-type postgresql \
  --scale-rule-metadata "query=SELECT wanted FROM game_runner_demand" "targetQueryValue=1" \
  --scale-rule-auth "connection=database-url"
```

### 7.6 Play one Game

The app queues Game *pairs*, so this queues two Games; step 3 stops after the first. The estimate next to
the button is several dollars for Agents that have not played yet. It is deliberately high (ADR-0027).

1. With an empty queue, wait two minutes: **Execution history** stays empty.
2. In the deployed app open the Experiment *Slice 1: native-bare-v1 smoke test* → **Games** → **Queue Game
   pairs**, with 1 pair.
3. Within about a minute an execution appears as *Running* and the app shows the Game being played. Press
   **Stop after current Game**.
4. When the Game ends, the execution becomes **Succeeded**, the Game shows its result and, a little
   later, its Evaluations. No further execution starts.

| Symptom | Cause | Fix |
| --- | --- | --- |
| The Game stays queued, no execution starts | The scaler cannot read the database, or the queue is stopped or held | The app's status line says if it is stopped or held. Otherwise job → **System logs**: check the rule (7.5), the secret's form (7.1), and that PostgreSQL runs |
| Executions fail at once, again and again | Configuration; every poll tries again | Press **Stop after current Game** in the app to end the repeats, then read **Console logs**. If a Game is still shown as running, that is not enough: delete the scale rule (7.5) and add it back once the job is fixed |
| `needs both KINGSTURN_DATABASE_URL and KINGSTURN_FOUNDRY_ENDPOINT` | A variable is missing | 7.3 and 7.4 |
| The Game is aborted with an authentication error (401 or 403) | The Foundry role is missing or not active yet | 7.4, step 3; wait five minutes and queue another Game |
| `Another Game worker is active` | The API still plays Games itself | 7.2 |
| Nothing for 10 minutes after a cap was raised | A held queue pauses the job | Wait, or press *Stop after current Game* and then *Resume* |

### 7.7 Let CD update it

1. `caj-kingsturn-runner` → **Access control (IAM)** → **Container Apps Jobs Contributor** →
   `id-kingsturn-github`. On this job only, as in 5.4.
2. Tell CD the job's name:

   ```powershell
   gh variable set AZURE_RUNNER_JOB_NAME --body caj-kingsturn-runner
   ```
3. GitHub → **Actions → CD** → the newest run → **Re-run all jobs**. The deploy job's last step points the job at the release's image.
4. Add the job to the **Inventory**.

> **Releasing while Games are queued.** CD waits up to 45 minutes for the Game being played to end, since
> changing the job may stop it. If the step gives up, press **Stop after current Game**, wait, re-run the
> failed CD job, and **Resume**.

---

## Inventory — what actually exists

Update this table whenever you create or delete something, so the guide and Azure stay in sync.

| Resource | Name | Created | Notes |
| --- | --- | --- | --- |
| Resource group | `rg-kingsturn-dev` | 2026-12-03 | France Central |
| Log Analytics workspace | `log-kingsturn-dev` | 2026-12-03 | Created with the first (Express) environment; reuse it |
| Container Apps environment | `cae-kingsturn-dev` | 2026-12-03 | `WorkloadProfiles` mode, created with the CLI (two portal attempts produced Express and were deleted) |
| Container app (API) | `ca-kingsturn-api` | 2026-12-03 | Internal ingress :8000, insecure allowed, 0–1 replicas, health probes |
| Container app (web) | `ca-kingsturn-web` | 2026-12-03 | External ingress :8080, `API_UPSTREAM=http://ca-kingsturn-api`, 0–1 replicas — verified end to end |
| Managed identity | `id-kingsturn-github` | 2026-12-03 | Federated credential for `environment:production` (immutable-ID subject format). *Container Apps Contributor* on the resource group; *Container Apps Jobs Contributor* on `caj-kingsturn-migrate` (2026-12-04, CLI) and `caj-kingsturn-runner` (2026-12-10, CLI) only |
| Key Vault | `kv-kingsturn-pp` | 2026-12-03 | RBAC; owner has *Key Vault Secrets Officer*. Secret `database-url`: version 2 (2026-12-04) fixed the host to `psql-kingsturn-pol`; version 3 (2026-12-10) uses the plain `postgresql://` form. The API and both jobs reference it versionless |
| Container Apps job | `caj-kingsturn-migrate` | 2026-12-04 | Manual trigger, API image, `python -m kingsturn.adapters.persistence.migrations`, timeout 600 s, no retries, system identity with *Key Vault Secrets User*. First successful run 2026-12-04 02:29 UTC applied migration `0003` |
| Sign-in on the web app | app registration `kingsturn-web` | 2026-12-10 | Single tenant, assignment required, allow-list in the app's sign-in settings: the owner only. `/api/health/database` is open. **Client secret expires 2027-06-07** |
| Container Apps job | `caj-kingsturn-runner` | 2026-12-10 | Event-driven (`postgresql` rule `queued-games`, every 30 s, at most 1 execution), API image, `python -m kingsturn.runner`, 0.25 CPU / 0.5 Gi, timeout 21600 s, no retries. System identity with *Key Vault Secrets User* and *Cognitive Services OpenAI User*. Created with the CLI. The first Game (2026-12-10 01:43 UTC) was played by an earlier job of the same name, recreated at 01:55 UTC |
| PostgreSQL flexible server | `psql-kingsturn-pol` | 2026-12-03 | **Poland Central**, B1ms, PG 17, 32 GiB, HA off; database `kingsturn`. Failed attempts in France Central and Italy North auto-deleted |
| Foundry resource + project | `aif-kingsturn-pp` / `proj-kingsturn` | 2026-12-03 | France Central; owner needs the *Foundry User* role to use the project, and *Cognitive Services OpenAI User* (assigned 2026-12-03 by CLI) to call Models |
| Model deployments | `gpt-4.1-mini` (portal), `gpt-oss-120b`, `Phi-4`, `Phi-4-reasoning`, `Llama-3.3-70B-Instruct` (CLI) | 2026-12-03 | Global Standard; capacities 100 / 1000 / 20 / 20 / 20 k tokens/min. Retirement: Phi-4 and Phi-4-reasoning 2027-01-17, gpt-4.1-mini 2027-04-14, gpt-oss-120b 2027-09-15 |
