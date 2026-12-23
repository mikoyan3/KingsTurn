---
plugin: grill
version: 1.2.3
date: 2026-12-04
target: C:/Users/Perovic/Desktop/Diplomski Rad/KingsTurn
style: Multi-Perspective Panel
addons: none
agents: [grill:recon, grill:architecture, grill:error-handling, grill:security, grill:testing]
---

# KingsTurn — Grill Report (Multi-Perspective Panel)

**Scope.** The whole repo at commit `db7edd3` (129 tracked files, about 1.5k lines of hand-written source). Covered: backend (`backend/src/kingsturn`), frontend (`frontend/src`), CI/CD (`.github/workflows`), Docker and compose, and the ADRs and guides in `docs/`.

**How it ran.** Recon first, then four specialists in parallel: architecture, error handling, security, and testing/CI. All four finished. The edge-case agent did not run, because that one belongs to Paranoid Mode. No add-on pressure tests were selected.

**Verification.** The headline claims were re-checked by hand against the source: the CD trigger, CI cancellation, uncapped `Retry-After`, the ADR-0013 wording, nginx forwarding, `.mcp.json`, the lineup count and the CORS doc mismatch. Line numbers below are as of `db7edd3`.

**Context that sets the severity scale.** The core domain does not exist yet. There is no `domain/` package, no python-chess, no MCP, no agent loop and no endpoint that spends tokens. The ORM is empty and the baseline migration does nothing. So nothing below is **actively** harmful today, and **there are no `[CRITICAL]` findings**. Most `[HIGH]` items are *latent*: they turn into incidents the day the Game runner or the agent loop merges. That makes now the cheapest moment to fix them.

---

## 1. Consolidated findings (deduplicated across agents)

Each finding lists the agents that raised it. Where agents disagreed on severity, the reasoning for the chosen level is given.

### HIGH

**H1. `Retry-After` is trusted without limits, and a Turn has no wall-clock deadline.** *(error-handling, architecture, testing)*
- **File**: `backend/src/kingsturn/adapters/providers/foundry.py:208-219`, retry loop `:66-88`
- **Evidence**: `if retry_after is not None: return retry_after`. `float()` also accepts `"-1"` (then `time.sleep` raises `ValueError`), `"inf"` (`OverflowError`) and `"nan"`.
- **Observation**: Azure quota exhaustion commonly sends `Retry-After` values of minutes to hours. With 5 attempts, one Turn can block for hours. With no header at all, the worst case is still about 25 minutes (5 × 300 s read timeout plus backoff). There is no jitter, so parallel Games retry in lockstep. Negative or infinite values escape as raw exceptions and the collected `failures` are lost. Both retry tests pass `sleep=lambda _seconds: None` (`backend/tests/test_foundry_model_client.py:221,244`), so no test checks how long the client waits.
- **Proposed change** `[< 1 day]`:
  - Clamp with `math.isfinite` and `min(max(ra, 0), MAX_RETRY_AFTER)`. Treat values above the cap as a non-retryable quota-exhausted `ProviderUnavailable`.
  - Read `retry-after-ms` first.
  - Add a per-`complete()` `deadline_seconds` and full jitter.
  - Tests: record the sleeps (`slept: list[float] = []; sleep=slept.append`) and assert `[2.0, 4.0]`, `[7.0]`, the capped value and `earlier_failures` on exhaustion.
- **Tradeoff**: You get bounded Turn time, which a fair comparison needs. You lose calls that would have succeeded after a very long wait.

**H2. Malformed 2xx bodies escape the error taxonomy and drop the raw research data.** *(error-handling, testing)*
- **File**: `foundry.py:178-189` (`_parse`) and `:125`
- **Evidence**: `id=call["id"], name=call["function"]["name"], arguments=call["function"]["arguments"]`
- **Observation**: Each of these raises a bare `KeyError`, `TypeError` or `AttributeError`: a tool call without `id`, `arguments` sent as an object, a list body, or `choices` as a dict. None of them is a port exception. The agent loop cannot classify the failure, and `raw_request` and `raw_response` are lost. Those weird responses are exactly the ones the thesis must record. Also, `usage.get("prompt_tokens", 0)` lets an explicit `null` through.
- **Proposed change** `[< 1 day]`:
  - Test first: a 200 response whose tool call lacks `id` must raise a typed error with `raw_response` kept.
  - Wrap `_parse` and raise `MalformedResponse(ModelRequestRejected)`.
  - Coerce token counts with `or 0`.
- **Tradeoff**: Every call ends in a recordable outcome. The cost is one more exception type.

**H3. CD deploys commits that CI never verified.** *(testing, security)*
- **File**: `.github/workflows/cd.yml:8-11` and `:60-71`; `.github/workflows/ci.yml:12-14`
- **Evidence**:
  - CD triggers on `on: push: branches: [main]` plus `workflow_dispatch:`.
  - `deploy-azure` has `needs: publish-images` only.
  - CI has `cancel-in-progress: true` keyed on `github.ref`, and that includes `main`.
- **Observation**:
  - CD and CI race each other.
  - Two quick merges cancel CI for the first commit, but CD still deploys it.
  - `workflow_dispatch` can deploy any branch. The `production` environment has no branch rule, and the guide says required reviewers are "Optional" (`docs/guides/azure-portal-setup.md:207`).
  - That image then runs with the API's managed identity, which can read the DB password from Key Vault and spend Foundry credit.
- **Proposed change** `[< 1 day]`:
  - Trigger CD with `workflow_run: {workflows: [CI], types: [completed], branches: [main]}`.
  - Gate it on `conclusion == 'success'` and check out `head_sha`.
  - Add `if: github.ref == 'refs/heads/main'` on deploy.
  - In CI, set `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`.
  - In the environment, limit deployment branches to `main` and add yourself as required reviewer.
  - Add a branch ruleset that requires all CI checks, and document it in `docs/guides/development-workflow.md`.
- **Tradeoff**: Only verified code ships. Deploys start about 5 minutes later and cost one approval click.

**H4. No migration step and no post-deploy check in CD.** *(testing, error-handling)*
- **File**: `.github/workflows/cd.yml:77-87`
- **Observation**:
  - `az containerapp update` returns before the new revision is healthy.
  - Migrations are run by hand.
  - `/api/health/database` already reports `schema_up_to_date`, but nothing reads it.
  - This is harmless while `0001_baseline.py` is empty. It becomes a production schema/code mismatch with the first real table, from the Game runner.
- **Proposed change** `[< 1 week]`:
  - Add a Container Apps Job that runs `python -m kingsturn.adapters.persistence.migrations` on the new image before the API update. Per ADR-0011 the owner builds the first Job in the portal.
  - After the update, poll `/api/health/database` and fail unless `schema_up_to_date == true`.
  - Keep migrations expand-only.
- **Tradeoff**: Failed deploys become visible. You get one more Azure resource and about a minute per deploy.

**H5. Entra sign-in as planned admits the whole tenant, not just the researcher.** *(security)*
- **File**: `docs/adr/0013-entra-built-in-sign-in-single-researcher.md:13-14`. The `docs/guides/azure-portal-setup.md` guide has no auth section.
- **Evidence**: The ADR says "Only the researcher's account, and accounts they invite … are allowed in." By default, Container Apps Easy Auth with Entra accepts *any* account in the tenant. On a student subscription that is likely the university tenant.
- **Scenario**: Once a Game-start endpoint exists, any classmate can sign in and burn the student credit. Per-deployment TPM caps limit the rate, not the total.
- **Proposed change** `[< 1 day]`:
  - In the sign-in guide, set the Enterprise Application to "Assignment required = Yes" and assign only the researcher and the mentor.
  - Require authentication, so anonymous requests get 401/302.
  - Mark the sign-in issue as *blocking* the first token-spending endpoint.
  - Add an app-level per-Experiment token budget alongside the Azure budget alert.
- **Tradeoff**: The ADR's promise becomes true. Inviting the mentor becomes a manual step.

**H6. The `ModelClient` port is synchronous, but the planned in-process MCP (ADR-0012) is async-only.** *(architecture)*
- **File**: `backend/src/kingsturn/application/ports/model_client.py:120-125`; `foundry.py:55,62`
- **Evidence**: `def complete(self, request: ModelRequest) -> ModelResponse:` and `sleep: Callable[[float], None] = time.sleep`
- **Observation**: The Python MCP SDK uses anyio sessions. An async agent loop that calls a sync `complete()` either blocks the event loop during backoff sleeps of up to 60 s or more, or needs `to_thread` wrappers everywhere.
- **Proposed change** `[< 1 day]`: Decide this in an ADR *before* the agent-loop issue starts. Recommended: `async def complete`, `httpx.AsyncClient` and an injectable async sleep.
- **Tradeoff**: One concurrency model everywhere. The cost is rewriting about 15 Foundry tests and adding anyio/pytest-asyncio. It is cheapest now.

**H7. Port messages are untyped OpenAI wire dicts, so vendor format leaks into `application`.** *(architecture)*
- **File**: `model_client.py:28-29`; `foundry.py:151`
- **Evidence**: `messages: tuple[Mapping[str, Any], ...]` and `body = {"model": request.deployment, "messages": list(request.messages)}`
- **Observation**: The agent loop will have to hand-build `{"role":"assistant","tool_calls":[{"id","type":"function","function":{…}}]}` and `{"role":"tool","tool_call_id":…}`. Nothing type-checks those dicts. `deployment` is also a Foundry term. ADR-0012's "provider-agnostic port" holds only by convention.
- **Proposed change** `[< 1 day]`:
  - Add typed `SystemMessage`, `UserMessage`, `AssistantMessage(content, tool_calls, reasoning_content)` and `ToolResultMessage(call_id, content)`.
  - Add `ModelResponse.as_message()`.
  - Rename `deployment` to `model` at the port.
- **Tradeoff**: A typed Turn trace. The cost is a little mapping code.

**H8. Zero logging anywhere in the backend.** *(error-handling)*
- **File**: `backend/src/kingsturn/` (whole package). No `logging` or `getLogger` import exists.
- **Observation**:
  - Retries can sleep for minutes without a trace.
  - Swallowed DB errors (`database.py:43-46`) leave no record.
  - Log Analytics receives only uvicorn's plain access log.
  - There is no request or correlation ID.
- **Proposed change** `[< 1 week]`:
  - Configure JSON logging once in `create_app`.
  - Add request-ID middleware with a contextvar.
  - Log each retry at WARNING (attempt, status, sleep, deployment) and each swallowed DB error, with the URL credentials stripped.
  - Add `azure-monitor-opentelemetry` once App Insights exists.
- **Tradeoff**: You can debug games running in Azure. The cost is a small dependency.

**H9. Test infrastructure for the chess core does not exist yet.** *(testing)*
- **File**: `backend/tests/` (missing support code)
- **Observation**: Move legality, Turn accounting and forfeit rules (ADR-0010) are the thesis's core data. Without a fake model client and domain-level fixtures, they will end up tested through `httpx.MockTransport`, or not at all.
- **Proposed change** `[< 1 week]`:
  1. `tests/fakes.py::FakeModelClient`, which returns scripted responses or exceptions and records each request. Run one shared contract suite against both the fake and `FoundryModelClient`.
  2. `hypothesis` property tests: every `board.legal_moves` is accepted in SAN and UCI; garbage is rejected; Turn records rebuild the final FEN; illegal-move retries never advance the board.
  3. Golden PGNs for mate, stalemate, threefold repetition, the 50-move rule, underpromotion, castling and en passant.
  4. An injected clock and seed.
  5. A fake engine port, plus one `@pytest.mark.engine` test that uses the real engine.
- **Tradeoff**: The core gets thorough coverage without spending tokens. The cost is about a week of setup and 10–30 s of CI.

### MEDIUM

| ID | Finding | File | Source agents | Fix | Effort |
|---|---|---|---|---|---|
| M1 | A token-provider failure (for example a managed-identity endpoint blip) is always fatal as `ModelClientNotConfigured`. It is raised inside the retry loop, so the collected `failures` are discarded. The "az login" hint is wrong in production. The port docstring leaves this exception out. Raised as HIGH by error-handling and LOW by architecture; MEDIUM because it only bites once the client runs on managed identity in Azure. | `foundry.py:139-145`, `model_client.py:124` | error-handling, architecture | Map `ClientAuthenticationError`/`CredentialUnavailableError` to NotConfigured and transport/timeout errors to `ProviderUnavailable`. Fix the docstring. Choose the hint by environment. | < 1 day |
| M2 | 401, 403 and 404 are labelled `ModelRequestRejected` ("the Provider refused the request"). They are configuration faults, and charging them to the Agent skews per-Model results. | `foundry.py:109-115` | error-handling | Map `{401,403,404}` to `ModelClientNotConfigured`. Keep 400 and 422 as rejected. | < 1 day |
| M3 | The final `ProviderUnavailable` carries no raw request or body. Read-timeout retries of a non-idempotent POST may be billed without being recorded. | `model_client.py:56-101`, `foundry.py:96-108` | error-handling | Add `raw_request`/`raw_response` to `ProviderUnavailable` and `TransientFailure`. Add a `possibly_billed` flag for read timeouts. | < 1 day |
| M4 | The response contract lacks cached-input tokens, `served_model` and `system_fingerprint`. Prices are hard-coded in an adapter CLI and marked "UNVERIFIED". | `model_client.py:47-79`, `check.py:40-44` | architecture | Add the fields. Make price-as-of-date a versioned domain concept and compute cost in `application`. | < 1 day |
| M5 | There is no composition root. `AppDependencies` lives in the ASGI module, and the Entra-vs-key choice exists only in `check.py`. The future Container Apps Job executor will copy it a third time. | `main.py:14-28`, `check.py:142-150` | architecture | Add `kingsturn/bootstrap.py` with `build_dependencies(settings)` and `build_model_client(settings)`, typed as ports. | < 1 day |
| M6 | Nothing enforces the dependency rule. The HTTP adapter already imports the persistence adapter, and that is the template the next routers will copy. | `adapters/http/health.py:9` | architecture | Add `import-linter` with a layers contract to CI (domain may not import sqlalchemy, httpx, fastapi or azure). | < 1 day |
| M7 | CI builds the runtime image, then CD rebuilds it from moving base tags. `latest` is pushed before anything verifies it. | `cd.yml:47-58`, `ci.yml:95-102` | testing | Push `sha-*` from CI on main. In CD, retag by digest and move `latest` only after a healthy deploy. Pin base images by digest. | < 1 day |
| M8 | The compose smoke test runs the API from `target: dev`. The shipped `runtime` image is never started. | `compose.yaml:43-46`, `ci.yml:104-117` | testing | Add an `api-prod` (runtime) service under the `prod` profile. Assert `/api/health/database` → `schema_up_to_date`. | < 1 day |
| M9 | Third-party actions are pinned by mutable tags in jobs that have `id-token: write` or `packages: write`. | `cd.yml:37,38,44,50,72` | security | Pin each one to a full commit SHA with a `# vX.Y` comment. Dependabot keeps the pins current. | < 1 day |
| M10 | Production Postgres has "Allow public access from any Azure service" enabled, password-only auth and `sslmode=require`. | `docs/guides/azure-portal-setup.md:263` | security | Use firewall rules for the Container Apps outbound IPs. Later, switch to Entra auth with managed identity and `verify-full`. | < 1 week |
| M11 | `.mcp.json` runs `npx shadcn@latest mcp`, an unpinned download on a machine with Azure Owner and `gh` credentials. | `.mcp.json:4-5` | security | Pin to the lockfile version (`shadcn@4.24.0`, or `npm exec --prefix frontend`). Update `docs/guides/skills-and-plugins.md`. | < 1 day |
| M12 | Config fails fast only on types. `production` starts without `database_url`. `database_url` is a plain `str` holding a password. | `config.py:15-26` | error-handling | Add an `after` model validator per environment. Make `database_url` a `SecretStr`. | < 1 day |
| M13 | Compose never passes `KINGSTURN_FOUNDRY_*` to `api`. `.env.example` claims compose "reads this file", but that is only true for interpolation. Entra auth cannot work in the container. | `compose.yaml:43-52`, `.env.example` | error-handling, recon | Add both env entries. Fix the wording. Document that the API key (or a read-only `~/.azure` mount) is needed in containers. | < 1 day |
| M14 | Migrations are tested only upward from empty. There is no downgrade test and no ORM-vs-migration drift check. | `adapters/persistence/migrations/`, `tests/conftest.py:58-62` | testing | Add a `compare_metadata(...) == []` test plus a stairway (up/down/up) test. | < 1 day |
| M15 | Six of the ten recorded fixtures are unused, including `gpt-oss-120b-tool-call.json`, the hardest real response shape. | `backend/tests/fixtures/foundry/` | testing | Add a contract test parametrized over `*-plain`, `*-tool-call` and `*-tools-rejected`. | < 1 day |
| M16 | The DB health check collapses every error to `"unreachable"` and logs nothing. | `database.py:43-46` | error-handling | `logger.warning(..., exc_info=True)` (depends on H8). Optionally add an `error_class` field. | < 1 day |
| M17 | Frontend response types are hand-written. Only `GET` exists. Errors drop FastAPI's `detail`, which the Harness editor forms will need. | `frontend/src/api/client.ts:11-15` | architecture, error-handling | Generate types with `openapi-typescript` (checked in CI). Add `sendJson` and an `ApiError{status, detail}` class. | < 1 day |

### LOW (grouped by file in the fixing plan)

- L1. `foundry.py:96-99,62`: `httpx.DecodingError` and `TooManyRedirects` escape, because only `TransportError` is caught. The class-owned `httpx.Client` is never closed. *(error-handling)*
- L2. `main.py:53`: `app = create_app()` runs at import time and there is no lifespan, so `Database.dispose()` never runs. *(architecture, recon)*
- L3. `check.py:40-60`: the lineup and a hand-written `submit_move` schema live in a provider adapter and will drift from the MCP tool list. *(architecture)*
- L4. Docs vs code:
  - `docs/architecture/README.md:59` says "no CORS configuration", but `main.py:44-46` installs `CORSMiddleware` with `allow_methods=["*"]`.
  - CLAUDE.md line 4 says models play "against engines", but ADR-0006 says there are no Engine opponents.
  - "Run" terminology is still used after ADR-0006 replaced it.
  - CHANGELOG line 33 says "Four lineup Models deployed", but `check.py` LINEUP has 3.

  *(architecture, recon; re-checked by hand)*
- L5. `frontend/nginx/default.conf.template:17-18`:
  - `$proxy_add_x_forwarded_for` combined with uvicorn `--forwarded-allow-ips "*"` (`backend/Dockerfile:45`) lets the client choose its recorded IP.
  - `X-Forwarded-Proto $scheme` sends `http` behind TLS.
  - Never authorize on `X-MS-CLIENT-PRINCIPAL*` at the internal API ingress.

  *(security)*
- L6. `frontend/nginx/default.conf.template`: no `server_tokens off`, CSP, `frame-ancestors`, `nosniff` or `Referrer-Policy`. *(security)*
- L7. `frontend/package.json:23,29`: the `shadcn` CLI is a runtime dependency. Confirm the publisher of the `cn` package. Use `npm ci --ignore-scripts`. *(security)*
- L8. The Foundry resource still accepts API keys. Set `disableLocalAuth=true` once local work uses `az login`. *(security)*
- L9. `database.py:49-60`: the test-only `truncate_all_tables` lives on the production class and quotes table names by hand. *(security)*
- L10. `ci.yml:52`: no coverage `fail_under`. *(testing)*
- L11. `docs-gate.yml:36`: a one-character README edit passes the docs gate. *(testing)*
- L12. Uncovered paths: the `api-key` header, the constructor `ValueError`, and serialization of `reasoning_effort` and `stop`. Reasoning settings are an experiment variable. *(testing)*
- L13. `check.py` (which produces every fixture) has no tests. *(testing)*
- L14. Frontend: no React error boundary. `ApiStatus` shows "API unreachable" for every error class and stays green while the DB is down. The `format.ts` tests don't pin `TZ`. *(error-handling, testing)*
- L15. `frontend/package.json:7`: `engines` says node `>=24`, but the Dockerfile and CI use node 26. *(recon)*

### GOOD (worth keeping as-is)

- **Port error taxonomy and audit trail.** There are three outcomes: retryable, rejected and misconfigured. Each attempt is recorded as `TransientFailure`, `earlier_failures` is set on exhaustion, raw request and response are kept on success and on rejection, reasoning tokens are normalised across OpenAI and gpt-oss shapes, and `sleep` and `http_client` are injectable. (`model_client.py:56-109`, `foundry.py:66-132`)
- **Foundry contract tests** mock only the HTTP boundary, assert the exact wire body and use real recordings. Retry tests never sleep for real. (`test_foundry_model_client.py`)
- **Real-Postgres tests** use a throwaway DB per session, `DROP … WITH (FORCE)` and per-test truncation, and fail loudly in CI when the database URL is unset. Health is tested across the migrated, unmigrated, unreachable and broken-`alembic_version` states through `create_app`. (`conftest.py`, `test_health.py`)
- **Health split.** `/api/health` does no I/O, so a DB outage does not cause restart loops. `/api/health/database` reports schema drift. (`adapters/http/health.py`)
- **Workflow hygiene:**
  - `permissions: contents: read` by default, with elevated permissions granted per job.
  - No `pull_request_target`.
  - Untrusted values reach `run:` through `env:`.
  - OIDC for Azure.
  - `timeout-minutes` on every job.
  - `uv sync --locked` and `npm ci`.
  - Grouped Dependabot updates.
  - The compose smoke test uses `curl --retry`, not sleeps.
- **Secrets hygiene.** `.env*`, `*.pem` and `*.key` are git-ignored and docker-ignored. `.npmrc` is passed as a BuildKit secret. The key is a `SecretStr`. The fixtures contain no keys, tokens or PII.
- **Containers.** The API runs as non-root uid 10001 with only the venv copied. Web uses `nginx-unprivileged`. Compose binds every port to 127.0.0.1. The API ingress is internal only.
- **Frontend.** The QueryClient is injected for tests and there is one hook per endpoint. Health refetches on focus, not on a timer, so the scale-to-zero container can sleep. Tests query by role and accessible name.

---

## 2. The Panel

### Staff Backend Engineer
1. **Settle async vs sync now (H6).** The agent loop, MCP client and FastAPI should share one concurrency model. Today the change touches one adapter and about 15 tests. After the loop exists, it touches everything. *Risk:* pytest-asyncio and anyio friction in the test suite. Keep `sleep` injectable as an async callable so tests stay instant.
2. **Type the message model (H7).** The Turn trace is the thesis's primary artifact, and a `Mapping[str, Any]` is a weak thing to build it on. *Risk:* over-modelling. Keep exactly the four message variants the loop needs, and keep the raw JSON alongside them for audit.
3. **Add a composition root and import-linter (M5, M6).** There are three entry points (API, executor job, check CLI), and the hexagon is a claim the thesis will make, so a CI check should back it. *Risk:* none worth noting.

### Security Engineer
1. **Make the sign-in restriction real before the first token-spending endpoint (H5).** This is the only path where an outsider can spend your money. *Risk:* forgetting to assign the mentor, which is a one-time manual step.
2. **Gate deploys (H3) and pin actions by SHA (M9).** Together these close the chain "unreviewed ref or hijacked tag → production image → managed identity → Key Vault and Foundry". *Risk:* a slower deploy loop.
3. **Pin the MCP server (M11) and narrow Postgres exposure (M10).** The dev machine holds Owner-level Azure credentials, so `@latest` is a supply-chain foothold. *Risk:* firewall IPs must be kept current. Entra DB auth adds a SQLAlchemy connect hook.

### SRE
1. **Gate CD on CI, and deploy the same artifact CI tested (H3, M7, M8).** Today, what runs in production has never been started in CI. *Risk:* `workflow_run` is harder to debug. Keep `workflow_dispatch`, limited to `main`.
2. **Migration Job and post-deploy health check (H4).** The health endpoint that reports `schema_up_to_date` already exists, so use it. *Risk:* expand-only migrations need discipline. Write that down in an ADR.
3. **Logging with request IDs (H8, M16).** Without it, a 40-minute stalled Game in Azure is undiagnosable. *Risk:* log volume. Retries log at WARNING, and the hot path logs nothing.

### Performance Engineer
The performance surface is small today; there is no hot path yet. My items are about the Game runner's throughput and cost.
1. **Bounded retries with jitter (H1).** Parallel Games behind one TPM quota will retry in sync without jitter, and an uncapped `Retry-After` turns one 429 into an hour of idle compute. *Risk:* retrying sooner than asked can cost one more 429. That is acceptable when the request is recorded.
2. **Async I/O (H6).** A sync client inside an async loop serialises Games on the threadpool. *Risk:* same as for the Staff Engineer.
3. **Cached-token accounting (M4).** Repeated system prompts are prompt-cached by the provider. Without `cached_tokens`, cost per Turn is overstated, and "cost per win" comparisons skew toward models with shorter prompts. *Risk:* none worth noting.

### Product / Research Owner (the thesis is the product)
1. **Correct failure attribution (M2, H2, M1).** A 401 counted as "Model refused" or a `KeyError` dropping the raw response corrupts per-Model results. ADR-0010 makes a forfeited Turn lose the game, so a mislabelled failure becomes a wrong game result. *Risk:* one more exception type in the loop.
2. **Reproducibility fields (M4, L12).** Record `served_model` and `system_fingerprint` per Turn, and test that `reasoning_effort` and `stop` actually reach the wire. A silently dropped reasoning setting would invalidate a whole experiment arm. *Risk:* none worth noting.
3. **Core-domain test infrastructure before the core lands (H9).** Move legality and Turn accounting are the dataset. Property tests and golden PGNs are cheap insurance. *Risk:* about a week of setup before visible features.

### Junior Developer Advocate
1. **Make the documented local setup true (M13, L15).** `.env.example` says compose reads the file, but the API container never receives the Foundry settings, so the first person to wire the model client hits a confusing "az login" error inside Docker. *Risk:* none worth noting.
2. **Fix doc drift (L4).** The architecture doc says there is no CORS, but there is. CLAUDE.md says "against engines", but the ADR says no engines. The CHANGELOG says four models, but the code has three. The thesis cites these documents, so they should be correct. *Risk:* none worth noting.
3. **Push back on ceremony.** A single-author thesis does not need an 85% coverage gate (L10) or a stricter docs gate (L11) right now. The existing Definition of Done already costs real time per PR. Spend that budget on H9 instead. *Risk:* coverage could slip, which is mitigated by test-first being the stated rule.

### Where the panel disagreed, and the resolution

| Disagreement | Positions | Resolution |
|---|---|---|
| **Honour `Retry-After` faithfully vs. cap it** | Research Owner: the provider's signal is data. SRE and Performance: an unbounded stall is unfair to time-sensitive comparisons. | **Cap it, and record it.** The requested value is already stored in `TransientFailure.retry_after_seconds`. A value above the cap ends the Turn as quota-exhausted, which ADR-0010 already classes as an infrastructure event that is never charged to the Agent. Fidelity is kept in the record, not in the wait. |
| **Async now vs. keep sync for simplicity** | Junior Advocate: sync is easier to read and test. Staff and Performance: the MCP SDK forces async. | **Async, decided in an ADR now.** The forcing constraint is external (the MCP SDK). Cost is lowest today, with one adapter and 15 tests. |
| **Coverage threshold and stricter docs gate** | SRE and Testing: enforce mechanically. Junior Advocate: ceremony tax on a solo thesis. | **Defer both (Phase 4).** Take import-linter (M6) instead. It guards a claim the thesis makes about its architecture, and it costs one CI step. Revisit coverage when the domain lands. |
| **Postgres Entra auth vs. firewall rules** | Security: remove the static password. SRE: Entra token refresh in SQLAlchemy adds moving parts. | **Firewall rules now, Entra auth as a later ticket.** The firewall rule removes the cross-tenant exposure for under a day of work. Password removal is valuable but not urgent for a single-user system. |
| **Pin MCP to the lockfile vs. `@latest` convenience** | Junior Advocate: `@latest` gets registry features. Security: Owner credentials on the same machine. | **Pin it.** Dependabot already bumps `shadcn` in the lockfile, so convenience is mostly preserved. |

### Unified plan (ordered)
1. **Before the agent-loop issue starts:** H6 (async ADR), H7 (typed messages), M5 and M6 (composition root and import-linter), H1 and H2 (bounded retries, malformed-response safety), M1, M2 and M3 (correct attribution), H9 (fake client and domain test harness).
2. **Before the Game runner adds the first table:** H4 (migration Job and post-deploy check), M14 (migration drift tests), H3, M7 and M8 (gated, single-artifact CD), H8 (logging).
3. **Before the first token-spending endpoint is reachable in Azure:** H5 (assignment-required sign-in, plus an app budget), M9, M10 and M11 (supply chain and DB exposure).
4. **Along the way:** M4, M12, M13, M15, M16, M17, then the LOW items when you touch each file.

---

## 3. Executive Summary

**Verdict.** For its stage, this is an unusually disciplined codebase:
- typed ports;
- a careful, recorded retry taxonomy;
- real-Postgres tests;
- least-privilege workflows;
- OIDC;
- non-root containers;
- extensive ADRs.

Nothing is broken today, because almost nothing that spends money or produces research data exists yet. The biggest risk is **timing**. Several seams the core will be built on are not ready for it:
- the sync, OpenAI-shaped `ModelClient` port;
- unbounded retries;
- untyped malformed-response failures;
- a CD pipeline that deploys unverified commits with no migration step;
- a sign-in design that, as written, admits the whole tenant.

Each is under a day to fix now, and costly after the agent loop and Game runner are built on top.

**Top 3 actions.**
1. **Reshape the model-client seam before the agent loop (H6, H7, H1, H2, M2).** Make it async, type the messages, bound the retries, and make every outcome typed and recordable. This is where the thesis's data quality is decided.
2. **Make CD deploy only CI-verified images, with a migration Job and a post-deploy health check (H3, H4, M7).** It has to land before the first real migration, or the first schema change becomes a production outage.
3. **Enforce "assignment required" on the Entra sign-in before any token-spending endpoint ships (H5).** It is the only route by which someone else can spend the student credit.

**Confidence.**

| Recommendation | Confidence | Why, and what would raise it |
|---|---|---|
| H1, H2 retry and parse hardening | **High** | Re-read in source, and the failing inputs are concrete. |
| H3 CD gating | **High** | Trigger and concurrency re-checked by hand. Raised further by confirming there is no branch ruleset (`gh api repos/:owner/:repo/rulesets`), which the agents could not see. |
| H5 Entra tenant-wide default | **Medium-High** | It is Easy Auth's documented default behaviour. Raised by confirming which tenant the app registration lives in. |
| H6 async decision | **Medium** | It depends on the ADR-0012 in-process MCP design staying as written. If you instead hand-roll tool dispatch without the MCP SDK, sync remains viable. |
| H4 migration Job | **High** on the need, **Medium** on the mechanism. An init container or a startup migration are alternatives worth one ADR paragraph. |
| H9 test infra | **High** | The value is clear. The exact scope should follow the first domain issue. |
| M10 Postgres exposure | **Medium** | Based on the portal guide, not the live resource. Confirm in the portal what was actually ticked. |

---

## Fixing Plan

### Phase 1: Critical fixes (do immediately)
None. No finding is `[CRITICAL]`, because no token-spending or data-producing path exists yet.

### Phase 2: High-priority fixes (this sprint, before agent loop and Game runner)

- **Finding**: H6. The sync `ModelClient` port conflicts with the async MCP SDK (`model_client.py:120-125`).
  - **Fix**: Write an ADR choosing async. Convert `complete` to `async def`, switch to `httpx.AsyncClient` and an injectable async sleep, and port the tests to anyio/pytest-asyncio.
  - **Effort**: < 1 day
  - **Files to modify**: `backend/src/kingsturn/application/ports/model_client.py`, `backend/src/kingsturn/adapters/providers/foundry.py`, `backend/src/kingsturn/adapters/providers/check.py`, `backend/tests/test_foundry_model_client.py`, `backend/pyproject.toml`, `docs/adr/0015-*.md`
- **Finding**: H7. Untyped OpenAI-wire message dicts in the port (`model_client.py:28-29`).
  - **Fix**: Add four typed message dataclasses and `ModelResponse.as_message()`, rename `deployment` to `model`, and serialise in `_request_body`.
  - **Effort**: < 1 day
  - **Files to modify**: `model_client.py`, `foundry.py`, `check.py`, `test_foundry_model_client.py`, `CONTEXT.md`
- **Finding**: H1. Unbounded `Retry-After`, no deadline, no jitter (`foundry.py:208-219`).
  - **Fix**: Clamp and validate the value, read `retry-after-ms`, add a per-call deadline and full jitter, and treat values above the cap as quota exhaustion. Add tests that record the sleeps and check exhaustion.
  - **Effort**: < 1 day
  - **Files to modify**: `foundry.py`, `test_foundry_model_client.py`, `docs/thesis/experiments.md` (retry policy is experiment-relevant)
- **Finding**: H2. Malformed 2xx bodies escape as `KeyError`/`TypeError` (`foundry.py:178-189`).
  - **Fix**: Write a failing test first, then wrap `_parse` and raise `MalformedResponse` with the raw data, and coerce `null` token counts.
  - **Effort**: < 1 day
  - **Files to modify**: `foundry.py`, `model_client.py`, `test_foundry_model_client.py`
- **Finding**: H3. CD is not gated on CI, main CI runs can be cancelled, and dispatch from any branch can deploy (`cd.yml:8-11,60-71`, `ci.yml:12-14`).
  - **Fix**: Switch CD to `workflow_run` with a success gate and `head_sha`. Add a main-only `if` on deploy. Make CI cancel PR runs only. Configure the environment branch policy and required reviewer, plus a branch ruleset, and document both.
  - **Effort**: < 1 day
  - **Files to modify**: `.github/workflows/cd.yml`, `.github/workflows/ci.yml`, `docs/guides/development-workflow.md`, `docs/guides/azure-portal-setup.md`
- **Finding**: H4. No migration step or post-deploy check (`cd.yml:77-87`).
  - **Fix**: The owner builds a migration Container Apps Job in the portal (ADR-0011) from a guide Claude writes. CD then updates and starts the Job, waits, updates the apps, and polls `/api/health/database` for `schema_up_to_date`. Add an ADR on expand-only migrations.
  - **Effort**: < 1 week
  - **Files to modify**: `.github/workflows/cd.yml`, `docs/guides/azure-portal-setup.md`, `docs/guides/deployment.md`, `docs/adr/0016-*.md`
- **Finding**: H5. Entra Easy Auth admits the whole tenant (`docs/adr/0013-*.md:13-14`).
  - **Fix**: Write a sign-in guide covering assignment required, assigned users and require authentication. Make the sign-in issue block the first token-spending endpoint. Add an app-level token budget per Experiment.
  - **Effort**: < 1 day
  - **Files to modify**: `docs/guides/azure-portal-setup.md`, `docs/adr/0013-entra-built-in-sign-in-single-researcher.md`, GitHub issue graph (blocked-by link)
- **Finding**: H8. No logging in the backend (`backend/src/kingsturn/`).
  - **Fix**: JSON logging setup in `create_app`, request-ID middleware, WARNING-level logs for retries and swallowed DB errors.
  - **Effort**: < 1 week
  - **Files to modify**: `backend/src/kingsturn/main.py`, new `backend/src/kingsturn/adapters/http/logging.py` (or `observability.py`), `foundry.py`, `database.py`, `docs/architecture/README.md`
- **Finding**: H9. No test infrastructure for the chess core (`backend/tests/`).
  - **Fix**: Add a `FakeModelClient` with a shared contract suite, hypothesis strategies for legal positions, golden PGNs, an injected clock and seed, and a fake engine port with an `engine` marker.
  - **Effort**: < 1 week
  - **Files to modify**: new `backend/tests/fakes.py`, new `backend/tests/contract/`, new `backend/tests/fixtures/pgn/`, `backend/pyproject.toml`, `.github/workflows/ci.yml`

### Phase 3: Medium-priority improvements (next sprint)

- **M1**: Classify token-provider errors (`foundry.py:139-145`). Map auth errors to NotConfigured and transport errors to `ProviderUnavailable`, fix the docstring, and choose the hint by environment. *< 1 day*. Files: `foundry.py`, `model_client.py`, `test_foundry_model_client.py`
- **M2**: Map 401, 403 and 404 to `ModelClientNotConfigured` (`foundry.py:109-115`). *< 1 day*. Files: `foundry.py`, tests, `docs/thesis/experiments.md`
- **M3**: Add raw request and body to `ProviderUnavailable` and `TransientFailure`, plus a `possibly_billed` flag (`model_client.py:56-101`). *< 1 day*. Files: `model_client.py`, `foundry.py`, tests
- **M4**: Add cached tokens, `served_model` and `system_fingerprint`, and move the versioned price table into the domain (`model_client.py:47-79`, `check.py:40-44`). *< 1 day*. Files: `model_client.py`, `foundry.py`, `check.py`, `CONTEXT.md`, `docs/thesis/experiments.md`
- **M5**: Add the composition root `bootstrap.py` (`main.py:14-28`, `check.py:142-150`). *< 1 day*. Files: new `backend/src/kingsturn/bootstrap.py`, `main.py`, `check.py`
- **M6**: Add an import-linter layers contract in CI (`adapters/http/health.py:9`). *< 1 day*. Files: `backend/pyproject.toml`, `.github/workflows/ci.yml`, `docs/adr/0002-*.md`
- **M7**: Use a single artifact. CI pushes `sha-*`, CD retags by digest, `latest` moves after a healthy deploy, and base images are pinned by digest (`cd.yml:47-58`). *< 1 day*. Files: `.github/workflows/ci.yml`, `.github/workflows/cd.yml`, `backend/Dockerfile`, `frontend/Dockerfile`
- **M8**: Add an `api-prod` runtime service to the compose smoke test and assert `schema_up_to_date` (`compose.yaml:43-46`). *< 1 day*. Files: `compose.yaml`, `.github/workflows/ci.yml`
- **M9**: SHA-pin third-party actions (`cd.yml:37-72`, `ci.yml`). *< 1 day*. Files: `.github/workflows/*.yml`
- **M10**: Replace "any Azure service" with outbound-IP firewall rules; Entra DB auth becomes a later ticket (`azure-portal-setup.md:263`). *< 1 week*. Files: `docs/guides/azure-portal-setup.md`, Azure portal (owner)
- **M11**: Pin the shadcn MCP to the lockfile version (`.mcp.json:4-5`). *< 1 day*. Files: `.mcp.json`, `docs/guides/skills-and-plugins.md`
- **M12**: Per-environment config validation and a `SecretStr` `database_url` (`config.py:15-26`). *< 1 day*. Files: `config.py`, `database.py`, tests
- **M13**: Pass `KINGSTURN_FOUNDRY_*` to the `api` service and fix the `.env.example` wording (`compose.yaml:43-52`). *< 1 day*. Files: `compose.yaml`, `.env.example`, `docs/guides/local-development.md`
- **M14**: Add a metadata-drift test and a stairway migration test (`tests/conftest.py`). *< 1 day*. Files: new `backend/tests/test_migrations.py`
- **M15**: Add a contract test parametrized over every recorded fixture (`tests/fixtures/foundry/`). *< 1 day*. Files: `test_foundry_model_client.py`
- **M16**: Log DB health failures (`database.py:43-46`). *< 1 day*. Files: `database.py`
- **M17**: Generate OpenAPI types, add `sendJson` and an `ApiError` class (`frontend/src/api/client.ts`). *< 1 day*. Files: `frontend/src/api/client.ts`, new `frontend/src/api/schema.d.ts`, `frontend/package.json`, `.github/workflows/ci.yml`

### Phase 4: Low-priority cleanup (when touching these files)

- **`backend/src/kingsturn/adapters/providers/foundry.py`**: L1 (catch `httpx.RequestError`; `close()` and context-manager support), L12 (tests for the api-key path, ctor `ValueError`, `reasoning_effort` and `stop` serialization).
- **`backend/src/kingsturn/adapters/providers/check.py`**: L3 (lineup and tool schema from the registry and MCP; move to `kingsturn/cli/`), L13 (tests using `FakeModelClient` and `tmp_path`).
- **`backend/src/kingsturn/main.py`** and **`backend/Dockerfile`**: L2 (`uvicorn --factory`, lifespan dispose), L5 (narrow `--forwarded-allow-ips`, together with the nginx fix).
- **`backend/src/kingsturn/adapters/persistence/database.py`**: L9 (move `truncate_all_tables` into test fixtures, use dialect quoting).
- **`frontend/nginx/default.conf.template`**: L5 (forward `X-Forwarded-For` and `X-Forwarded-Proto` from ingress), L6 (`server_tokens off` and a shared security-headers include).
- **`frontend/package.json`** and **`frontend/Dockerfile`**: L7 (`shadcn` to devDependencies, `npm ci --ignore-scripts`, check the `cn` publisher), L15 (align `engines.node` with 26).
- **`frontend/src/`**: L14 (route error boundary, `ApiStatus` error classes, pin `TZ` in vitest).
- **Docs** (`docs/architecture/README.md`, `CLAUDE.md`, `CHANGELOG.md`): L4 (CORS statement, the "against engines" wording, "Run" terminology, lineup count).
- **`.github/workflows/`**: L10 (coverage `fail_under`, deferred per the panel), L11 (docs gate requires CHANGELOG or journal, deferred per the panel).
- **Azure (owner, portal)**: L8 (`disableLocalAuth=true` on the Foundry resource).

### Dependency graph
- **H7 depends on H6.** Write the typed messages once, against the async signature.
- **H2, M1, M2 and M3 depend on H6/H7** only for conflict avoidance; they touch the same files, so do them in the same PR or right after.
- **H9's shared contract suite depends on H6 and H7.** The fake must implement the final port shape.
- **M16 depends on H8**, because there is nothing to log with until logging exists.
- **H4's post-deploy check depends on H3.** Gate CD first, then extend it.
- **M7 depends on H3.** Single-artifact promotion needs the `workflow_run` trigger.
- **M8 complements H4.** The smoke-test assertion on `schema_up_to_date` is the local twin of the post-deploy check.
- **M5 should precede the executor job** (Game runner), and **M6 should land with or before the first `domain/` module**.
- **H5 must land before** the first endpoint that starts a Game in Azure.
- **L3 depends on the MCP server existing.**

### Estimated total effort
- Phase 1: 0 days
- Phase 2: about 10 days (six items under a day each, three items under a week each)
- Phase 3: about 9 days (sixteen items under a day each, one item under a week)
- Phase 4: about 3 days (opportunistic)
- **Total: about 22 days**, of which about 4 days of Phase 2 (H6, H7, H1, H2, H5) should land before the agent-loop issue starts.
