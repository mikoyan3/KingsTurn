#!/usr/bin/env bash
# Run the browser end-to-end tests (#202) against a fresh Compose stack with the fake Model.
#
#   scripts/e2e.sh                 all tests; extra arguments go to `playwright test`
#
# Needs `npm ci` and `npx playwright install chromium` in frontend/. Spends no tokens, and runs next to
# the development stack: its own Compose project, database and port (E2E_WEB_PORT, default 15173).
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
cd "$root"

export E2E_WEB_PORT="${E2E_WEB_PORT:-15173}"
export E2E_BASE_URL="http://127.0.0.1:$E2E_WEB_PORT"

# Named explicitly: `down --volumes` must never reach the development database, nor the stack of another
# worktree's run on another port.
project="kingsturn-e2e-$E2E_WEB_PORT"
stack() { docker compose --project-name "$project" -f compose.yaml -f compose.e2e.yaml "$@"; }

finish() {
  local status=$?
  if [[ $status -ne 0 ]]; then stack logs --tail 100 api || true; fi
  stack down --volumes || true
  exit "$status"
}
trap finish EXIT

stack down --volumes
stack up --build --detach --wait --wait-timeout 240 web
(cd frontend && npm run test:e2e -- "$@")
