#!/usr/bin/env bash
# Fail when the frontend's generated API contract is stale (ADR-0030).
#
#   scripts/check_api_contract.sh
#
# Regenerates frontend/openapi.json and frontend/src/shared/api/generated/ from the backend
# (`npm run generate:api`) and fails if that changed, added or removed a file: a backend change to
# the API was committed without regenerating the client. Fix: `cd frontend && npm run generate:api`
# and commit the result. Needs uv (the backend) and frontend/node_modules.
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
cd "$root/frontend"

contract=(openapi.json src/shared/api/generated)

if ! npm run --silent generate:api >/dev/null; then
  echo "\`npm run generate:api\` failed, so the API contract was not checked. It needs uv and" \
    "frontend/node_modules: run \`cd frontend && npm ci\`, then \`npm run generate:api\`." >&2
  exit 1
fi

# Compared with the index, not HEAD: as the pre-commit hook, a contract regenerated and staged in
# the commit being made is current. In CI nothing is staged, so this is the same as HEAD.
stale="$(git diff --name-status -- "${contract[@]}" && git ls-files --others --exclude-standard -- "${contract[@]}")"
if [[ -n "$stale" ]]; then
  echo "The generated API contract is stale. Run \`cd frontend && npm run generate:api\` and commit:" >&2
  echo "$stale" >&2
  git --no-pager diff --stat -- "${contract[@]}" >&2
  exit 1
fi
echo "The generated API contract matches the backend."
