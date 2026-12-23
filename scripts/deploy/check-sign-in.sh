#!/usr/bin/env bash
# Fail unless the deployed web app refuses a visitor who is not signed in (#35, ADR-0013).
#
#   scripts/deploy/check-sign-in.sh <base-url>
#
# The page must redirect to sign-in and the API must not answer. The one path open without sign-in is
# /api/health/database, which CD polls, so paths that start with it are tried too: an exclusion that
# matched by prefix would open the API behind it.
set -euo pipefail

base_url="${1%/}"

# Sent as a browser: other clients may be answered 401 instead of being redirected.
status_of() {
  curl --silent --output /dev/null --write-out '%{http_code}' --path-as-is --max-time 60 \
    --user-agent "Mozilla/5.0 (KingsTurn CD)" "$base_url$1" || true
}

has_failed=0
status="$(status_of /)"
echo "  / -> $status"
if [[ "$status" != "302" ]]; then
  echo "::error::$base_url/ answered $status to an anonymous visitor, not a redirect to sign-in."
  has_failed=1
fi

for path in \
  /api/experiments \
  /api/health/database/../../experiments \
  /api/health/database/..%2f..%2fexperiments \
  /api/health/database%2f..%2f..%2fexperiments; do
  status="$(status_of "$path")"
  echo "  $path -> $status"
  # 000 is no answer at all, which proves nothing.
  if [[ "$status" == 2* || "$status" == 5* || "$status" == "000" ]]; then
    echo "::error::$base_url$path answered $status to an anonymous visitor, not a refusal."
    has_failed=1
  fi
done

if ((has_failed)); then
  exit 1
fi
echo "Anonymous visitors are refused."
