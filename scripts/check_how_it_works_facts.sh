#!/usr/bin/env bash
# Fail when the "How it works" page's generated facts are stale (how-it-works-page.md §16.4 check 1, #292).
#
#   scripts/check_how_it_works_facts.sh
#
# Regenerates frontend/src/features/how-it-works/facts/example-turn.json and example-tokens.json
# from KingsTurn's own code (`npm run generate:facts`) and fails if that changed, added or removed a
# file: a change to a prompt, a Tool, a limit, the parser or the move quality code was committed
# without regenerating the page's facts. Fix: `cd frontend && npm run generate:facts` and commit the
# result. Needs uv (the backend) and frontend/node_modules; no Stockfish and no model call.
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
cd "$root/frontend"

facts=(src/features/how-it-works/facts/example-turn.json src/features/how-it-works/facts/example-tokens.json)

if ! npm run --silent generate:facts >/dev/null; then
  echo "\`npm run generate:facts\` failed, so the How it works facts were not checked. It needs uv and" \
    "frontend/node_modules: run \`cd frontend && npm ci\`, then \`npm run generate:facts\`." >&2
  exit 1
fi

# Compared with the index, not HEAD, as in check_api_contract.sh: facts regenerated and staged in
# the commit being made are current. In CI nothing is staged, so this is the same as HEAD.
stale="$(git diff --name-status -- "${facts[@]}" && git ls-files --others --exclude-standard -- "${facts[@]}")"
if [[ -n "$stale" ]]; then
  echo "The How it works facts are stale. Run \`cd frontend && npm run generate:facts\` and commit:" >&2
  echo "$stale" >&2
  git --no-pager diff --stat -- "${facts[@]}" >&2
  exit 1
fi
echo "The How it works facts match KingsTurn's code."
