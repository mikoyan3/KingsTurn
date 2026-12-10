# Guide: play the first real Game (gpt-4.1-mini self-play, #69)

This guide walks through Slice 1's proof that real Models play. You start one gpt-4.1-mini vs gpt-4.1-mini
Game against Microsoft Foundry, let the background worker play it, then read back its result, trace
and **real cost per Turn**.

> **This spends real tokens.** Expect a few cents. The 2026-12-03 estimate in
> `docs/thesis/experiments.md` puts one Game at about $0.10–0.51 per Agent, ±2–3×. Only you start it.
> No agent and no CI job does.

## Why the API runs on the host, not in Docker

The Foundry client signs in with `DefaultAzureCredential`. Locally that means **your Azure CLI
sign-in**, and the `api` container has neither the Azure CLI nor your `~/.azure` folder. Running the API on
the host with `uv` therefore uses your own sign-in, and no API key ever touches disk. Postgres stays in
Docker.

The alternative is `KINGSTURN_FOUNDRY_API_KEY` in `.env` with `docker compose up`. It works, but it
keeps a key on disk, so this guide does not use it.

## 0. Prerequisites

- `main` is pulled and includes #66 (background worker), #67 (Price table v1) and #68 (stale-Game sweep).
- Azure CLI is signed in to the student subscription, and your user has the role **Cognitive Services
  OpenAI User** on the Foundry resource (see `azure-portal-setup.md`).
- Docker Desktop is running.

```powershell
az account show --query "{name:name, user:user.name}" -o table
```

## 1. Check model access (about $0.001)

This step makes three tiny calls per lineup Model. If gpt-4.1-mini fails here, stop and fix access first.
The Game would only abort.

```powershell
cd backend
$env:KINGSTURN_FOUNDRY_ENDPOINT = "https://aif-kingsturn-pp.services.ai.azure.com"
uv run python -m kingsturn.adapters.providers.check
```

## 2. Start Postgres, migrate and seed

The `migrate` service applies every migration, including `0004` (cost columns). It then seeds the Slice 1
Experiments, the Harness versions `native-bare-v1` and `native-bare-v2` and their Agents (two each).
Play on `native-bare-v2` (the Experiment "Slice 1: native-bare-v2 baseline") for baseline data: it allows
5 Illegal move attempts per Turn.

```powershell
cd ..
docker compose up -d db
docker compose run --rm migrate
docker compose stop api   # frees port 8000 if the Compose API was running
```

## 3. Run the API (and its worker) on the host

Run this in its own terminal and **leave it running**. `uvicorn` keeps that terminal busy, and
pressing Ctrl+C stops the API **and the worker that plays the Game**. You will see its log lines there:
each Game's lines carry `request_id` `game-<id>`.

```powershell
cd backend
$env:KINGSTURN_DATABASE_URL = "postgresql+psycopg://kingsturn:kingsturn-dev-only@127.0.0.1:5432/kingsturn"
$env:KINGSTURN_FOUNDRY_ENDPOINT = "https://aif-kingsturn-pp.services.ai.azure.com"
uv run uvicorn kingsturn.main:app --port 8000
```

At start-up the worker first sweeps any Game left `running` (#68). On a fresh database there is
none. If you stop the API (Ctrl+C) in the middle of the Game, the Game stays `running` until the next
start, which aborts it with an `orphaned` event. In that case, start a new Game.

## 4. Start the Game

Open a **second** PowerShell window and run this there, along with steps 5–7. If `Invoke-RestMethod`
says "Unable to connect to the remote server", the API from step 3 is not running. The seeded ids are fixed (`seed.py`): the Experiment is `…0001`, and the
gpt-4.1-mini Agent is `…0201`, which plays both sides.

```powershell
$api = "http://127.0.0.1:8000/api"
Invoke-RestMethod "$api/experiments" | ConvertTo-Json -Depth 5   # confirm the ids below

$body = @{
  experiment_id  = "00000000-0000-4000-8000-000000000001"
  white_agent_id = "00000000-0000-4000-8000-000000000201"
  black_agent_id = "00000000-0000-4000-8000-000000000201"
} | ConvertTo-Json
$game = Invoke-RestMethod "$api/games" -Method Post -ContentType "application/json" -Body $body
$game   # status: queued
```

## 5. Watch it play

The response comes back at once. The worker then claims the Game (`running`) and stores each Turn as
it ends.

```powershell
do {
  Start-Sleep -Seconds 5
  $g = Invoke-RestMethod "$api/games/$($game.id)"
  "{0}  turns={1}  cost so far={2}" -f $g.status, $g.turns.Count, $g.cost_usd
} while ($g.status -in @("queued", "running"))
$g | Select-Object status, result, termination, forfeit_reason, cost_usd, price_table_versions
```

Possible endings:
- **`finished`**: a result by the rules, or by a Forfeit (`forfeit_reason` says which rule).
- **`aborted`**: an infrastructure failure (ADR-0016). Read the last Turn's `infrastructure_events`,
  find the cause, fix it and run again. This is an acceptance criterion of #69.

## 6. Keep the trace

Save the full trace outside the repo. It contains raw model requests and responses.

```powershell
Invoke-RestMethod "$api/games/$($game.id)" | ConvertTo-Json -Depth 20 |
  Out-File -Encoding utf8 "$HOME\kingsturn-first-game-$($game.id).json"
```

## 7. Numbers for the journal

```powershell
$calls = $g.turns | ForEach-Object { $_.model_calls }
$lat = $calls | Measure-Object latency_ms -Average -Maximum
[pscustomobject]@{
  Turns                 = $g.turns.Count
  ModelCalls            = $calls.Count
  IllegalMoveAttempts   = ($g.turns | Measure-Object illegal_move_attempts -Sum).Sum
  MalformedToolCalls    = ($g.turns | Measure-Object malformed_tool_calls -Sum).Sum
  InputTokens           = ($g.turns | Measure-Object input_tokens -Sum).Sum
  OutputTokens          = ($g.turns | Measure-Object output_tokens -Sum).Sum
  AvgLatencyMs          = [math]::Round($lat.Average)
  MaxLatencyMs          = $lat.Maximum
  GameCostUsd           = $g.cost_usd
  CostPerTurnUsd        = [decimal]$g.cost_usd / $g.turns.Count
  CostPerTurnPerAgent   = "same Agent on both sides: Game cost / 2 for 'per Agent per Game'"
}
```

Costs come as decimal strings and name their Price table version. The current one, v2, holds Azure's list
prices of 2026-12-10 (`experiments.md`, "Price table versions"). If Azure changes a price, add a new version
there and in `domain/pricing.py`; never edit an old one.

## 8. Close #69

1. Add a dated entry to `docs/thesis/journal.md` with the result, termination, the numbers from step 7,
   and the real cost per Turn compared with the estimate. Also note anything surprising in how the
   Model played: illegal moves, prose instead of tool calls, slow Turns, retries.
2. In `docs/thesis/experiments.md`, replace "Re-estimate from measured cost per Turn after the first
   working slice" with the measured figure.
3. File a ticket for each surprise (`gh issue create`, `type:bug` or `type:spike`).
4. Open a PR with `Closes #69`. Merging it lets #19 close.

## Clean up

```powershell
# terminal 1: Ctrl+C stops the API and its worker
docker compose stop db
```
