# Local development

## One-time setup

Requirements: Windows 10/11 with **Docker Desktop**, **Git**, **Node 24+**, **Azure CLI**.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\bootstrap-dev.ps1
```

The bootstrap script installs `gh`, `uv` (+ Python 3.13), `azd` and Bicep from their official sources,
then runs the interactive sign-ins (GitHub, Azure) that only you can do. It is safe to re-run.
Open a **new terminal** afterwards so PATH changes apply.

Optional: `cp .env.example .env` to override local defaults. `.env` is git-ignored and agents are
denied read access to it (`.claude/settings.json`).

## Run the stack

```powershell
docker compose up --build        # add --detach --wait to run in the background
```

| Service | URL | Notes |
| --- | --- | --- |
| web | http://localhost:5173 | Vite dev server, hot reload; proxies `/api` → api |
| api | http://localhost:8000/docs | FastAPI with interactive OpenAPI docs; reloads on change in `backend/src` |
| migrate | (one-shot) | Applies database migrations and the seeded configuration, then exits; `api` starts only after it succeeded |
| db | 127.0.0.1:5432 | PostgreSQL 17 (loopback only; change with `POSTGRES_HOST_PORT`); `docker compose exec db psql -U kingsturn` |
| web-prod | http://localhost:8080 | Only with `docker compose --profile prod up --build`: the nginx image deployed to Azure (built SPA + `/api` proxy to api-prod). Use it to check production behaviour. |
| api-prod | (through web-prod) | Same profile: the API's `runtime` image, non-root and without hot reload. It plays no Games, as in Azure; `api` does. |

Ports bind to `127.0.0.1` only. Stop with `docker compose down` (add `--volumes` to wipe the database —
this deletes all local data).

## Tests and checks

| What | Command |
| --- | --- |
| Everything CI checks, on the host | `bash scripts/check.sh` (`--fast` skips the test suites; the pre-commit hook runs that) |
| Backend tests | `cd backend; uv run pytest` (needs `docker compose up -d db`; the Stockfish tests, seven today, skip without the binary) or `docker compose exec api pytest` (stack running, runs them all) |
| Backend lint/format/types | `uv run ruff check .` · `uv run ruff format .` · `uv run mypy` (in `backend/`; mypy covers `src` and `tests`; every `# type: ignore` / `# noqa` names its code and gives a reason, checked by `tests/test_suppressions.py`) |
| Backend coverage | `uv run pytest --cov` fails below the floor `fail_under` in `pyproject.toml` (93%, #163); CI and `scripts/check.sh` run it this way |
| Frontend | `cd frontend; npm run lint; npm run format:check; npm run typecheck; npm test; npm run build` (`npm run lint` is ESLint, then knip for unused files, exports and dependencies, `frontend/knip.json`; `npm run format` applies Prettier) |
| API contract (after a backend API change) | `cd frontend; npm run generate:api`, then commit `frontend/openapi.json` and `frontend/src/shared/api/generated/` (ADR-0030; `bash scripts/check_api_contract.sh` checks they are current, as CI does) |
| How it works facts (after changing a prompt, a Tool, a limit, the parser or move quality) | `cd frontend; npm run generate:facts`, then commit `frontend/src/features/how-it-works/facts/*.json` (#292; `bash scripts/check_how_it_works_facts.sh` checks they are current, as CI does; no Stockfish needed) |
| Analysis notebooks | `cd analysis; uv run pytest` (runs each notebook on `sample-bundle.zip`; see `analysis/README.md`) |
| Production images | `docker build --target runtime -t kingsturn-api backend` (same for `frontend`) |
| Browser end-to-end tests | `bash scripts/e2e.sh` (once before: `cd frontend; npm ci; npx playwright install chromium`). Starts its own Compose stack with a fake Model (`compose.e2e.yaml`, web on port 15173), runs Playwright and removes the stack; it spends no tokens and leaves the development stack and its data alone. A failed test keeps its trace: `cd frontend; npx playwright show-report`. Not part of `check.sh` |
| What CI runs | `.github/workflows/ci.yml` — same commands, plus a Compose smoke test of the runtime images it built |

## Database and migrations

- The schema is managed by **Alembic** migrations, kept inside the backend package so every image can
  run them. `docker compose up` applies them automatically through the `migrate` service.
- Apply them by hand: `docker compose run --rm migrate` (or, on the host,
  `uv run python -m kingsturn.adapters.persistence.migrations` with `KINGSTURN_DATABASE_URL` set).
- After migrating, the same command inserts the **seeded configuration** if it is missing: the Slice 1
  Experiments, Harness versions `native-bare-v1` and `native-bare-v2` and two Agents each
  (`adapters/persistence/seed.py`; it only inserts what is missing, so an older database gains the v2 rows). A
  schema-drift test fails if a migration and the ORM tables disagree.
- Playing a Game needs a model client: set `KINGSTURN_FOUNDRY_ENDPOINT` (and an Azure CLI sign-in or
  `KINGSTURN_FOUNDRY_API_KEY`), then `POST /api/games` with an Experiment and two of its Agents
  (`GET /api/experiments` lists them). Without it, `POST /api/games` answers 503. Tests use
  `FakeModelClient` instead and spend no tokens.
- New migration: add the next numbered file in the package's `migrations/versions/` folder, with
  `down_revision` set to the previous one. An autogenerate helper arrives with the first tables (#18).
- `GET /api/health/database` reports the database as `ok` / `unreachable` / `not-configured`, and
  whether the schema is at the newest migration. `GET /api/health` (liveness, used by probes) never
  touches the database, so a stopped database cannot make the API restart.

**Tests use a real PostgreSQL.** Each test session creates its own throwaway database on the server
named by `KINGSTURN_TEST_DATABASE_URL` (default: the Compose `db` on 127.0.0.1, port
`POSTGRES_HOST_PORT` or 5432, so a worktree that moved the port needs no URL), migrates it to
the newest revision, empties all tables before every test that uses the `database` fixture, and drops
the database at the end. Development data is never touched. CI runs the same tests against a
Postgres service container.

## Working on the host instead of Docker

Faster feedback for unit tests:

```powershell
cd backend;  uv sync;   uv run pytest -x
cd frontend; npm ci;    npm run test:watch
```

`uv` manages its own Python 3.13 — an older Python on your PATH (e.g. 3.9) is not used.

**Several worktrees at once** (parallel sessions or subagents): give each its own Compose project and
database port, and remove it when done, or the second one fails on port 5432:

```powershell
$env:POSTGRES_HOST_PORT = 5172          # e.g. 5 + the issue number
docker compose -p kt172 up -d db        # pytest in this terminal now uses port 5172
docker compose -p kt172 down -v         # when the ticket is done
```

## Troubleshooting

- **`'node' is not recognized` right after installing tools** — the shell kept an old PATH; open a new terminal.
- **Changes to `pyproject.toml` / `package.json` not picked up in containers** — rebuild: `docker compose up --build`.
- **Line endings** — `.gitattributes` forces LF for everything except `.ps1`; don't override it in your editor.
