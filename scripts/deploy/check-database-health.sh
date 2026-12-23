#!/usr/bin/env bash
# Fail unless the deployed API reports a reachable database at the newest migration (#46).
#
#   scripts/deploy/check-database-health.sh <base-url>
#
# <base-url> is the public web app (it proxies /api to the internal API). Polls
# GET /api/health/database until it answers {"status": "ok", "schema_up_to_date": true}, allowing
# for scale-from-zero start-up of both apps.
set -euo pipefail

base_url="${1%/}"
timeout_seconds="${HEALTH_TIMEOUT_SECONDS:-300}"
poll_seconds="${HEALTH_POLL_SECONDS:-10}"

python="${PYTHON:-python3}"
is_healthy='import json, sys
d = json.loads(sys.stdin.read())
sys.exit(0 if d.get("status") == "ok" and d.get("schema_up_to_date") is True else 1)'

deadline=$((SECONDS + timeout_seconds))
body=""
while ((SECONDS < deadline)); do
  body="$(curl --silent --max-time 30 "$base_url/api/health/database" || true)"
  echo "  $(date -u +%H:%M:%S) ${body:-<no answer>}"
  # stderr hidden: while the app starts the answer is empty or not JSON, and the line above shows it.
  if "$python" -c "$is_healthy" <<<"$body" 2>/dev/null; then
    echo "Database reachable and schema up to date."
    exit 0
  fi
  sleep "$poll_seconds"
done
echo "::error::$base_url/api/health/database did not report status ok and schema_up_to_date" \
  "true within ${timeout_seconds}s (last answer: ${body:-none})."
exit 1
