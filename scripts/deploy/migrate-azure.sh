#!/usr/bin/env bash
# Run the database migration job on a given image and wait for it to finish (#46, ADR-0018).
#
#   scripts/deploy/migrate-azure.sh <resource-group> <job-name> <image>
#
# Points the Container Apps Job at <image> (the release's exact API image), starts one execution and
# polls it until it succeeds or fails. Exits non-zero on failure, so CD stops before the API is
# updated: a new API never starts on a schema older than its code.
set -euo pipefail

resource_group="$1"
job="$2"
image="$3"
timeout_seconds="${MIGRATE_TIMEOUT_SECONDS:-660}"  # job replica timeout (600 s) + start-up margin
poll_seconds="${MIGRATE_POLL_SECONDS:-10}"

echo "Pointing job $job at $image"
az containerapp job update --name "$job" --resource-group "$resource_group" \
  --image "$image" --only-show-errors --output none

execution="$(az containerapp job start --name "$job" --resource-group "$resource_group" \
  --only-show-errors --query name --output tsv)"
echo "Started execution $execution"

deadline=$((SECONDS + timeout_seconds))
while true; do
  status="$(az containerapp job execution show --name "$job" --resource-group "$resource_group" \
    --job-execution-name "$execution" --only-show-errors --query properties.status --output tsv)"
  echo "  $(date -u +%H:%M:%S) $status"
  case "$status" in
    Succeeded)
      echo "Migration succeeded."
      exit 0
      ;;
    Failed | Stopped | Degraded)
      echo "::error::Migration job execution $execution ended as $status." \
        "Read its Console logs (portal: $job > Execution history). If it exited at once," \
        "check that the PostgreSQL server is running (docs/guides/azure-portal-setup.md, 5.3)."
      exit 1
      ;;
  esac
  if ((SECONDS >= deadline)); then
    echo "::error::Migration job execution $execution did not finish within ${timeout_seconds}s."
    exit 1
  fi
  sleep "$poll_seconds"
done
