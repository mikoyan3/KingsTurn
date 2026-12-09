#!/usr/bin/env bash
# Point the Game runner job at a release's image, between two Games (#35, ADR-0034).
#
#   scripts/deploy/update-runner-azure.sh <resource-group> <job-name> <image>
#
# Changing an event-driven job may end its running execution (KEDA's default; Azure does not say),
# which would abort the Game being played. An execution plays one Game, so this waits for the gap
# after it. If none comes in time it changes nothing and fails: the old runner keeps working on the
# new, expand-only schema (ADR-0018).
set -euo pipefail

resource_group="$1"
job="$2"
image="$3"
timeout_seconds="${RUNNER_TIMEOUT_SECONDS:-2700}"
poll_seconds="${RUNNER_POLL_SECONDS:-10}"

active_executions() {
  az containerapp job execution list --name "$job" --resource-group "$resource_group" \
    --only-show-errors --output tsv \
    --query "length([?properties.status=='Running' || properties.status=='Processing'])"
}

deadline=$((SECONDS + timeout_seconds))
while true; do
  active="$(active_executions)"
  if [[ "$active" == "0" ]]; then
    break
  fi
  if ((SECONDS >= deadline)); then
    echo "::error::$job was still playing a Game after ${timeout_seconds}s and keeps its old image." \
      "Press \"Stop after current Game\" in the app, wait for the Game to end, and re-run this job."
    exit 1
  fi
  echo "  $(date -u +%H:%M:%S) a Game is being played; waiting for it to end"
  sleep "$poll_seconds"
done

echo "Pointing job $job at $image"
az containerapp job update --name "$job" --resource-group "$resource_group" \
  --image "$image" --only-show-errors --output none
