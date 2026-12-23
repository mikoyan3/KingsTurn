#!/usr/bin/env bash
# Run the checks CI runs, on the host, and stop at the first failure.
#
#   scripts/check.sh          everything: hygiene, lint, format, types, backend and frontend tests
#   scripts/check.sh --fast   no test suites (the pre-commit hook runs this)
#
# Backend tests need the Compose database: `docker compose up -d db` (see docs/guides/local-development.md).
# `pipefail` matters: a check piped into `tail` once hid a failing mypy, and the commit went through.
set -euo pipefail

is_fast=false
case "${1:-}" in
  "") ;;
  --fast) is_fast=true ;;
  *) echo "usage: scripts/check.sh [--fast]" >&2; exit 2 ;;
esac

# In a linked worktree Git runs hooks with GIT_DIR set, and then takes the current directory as the top of
# the work tree: a check that changes directory sees every file as untracked (#248). Without these, Git finds
# the repository from the directory, as in a shell. GIT_INDEX_FILE stays: it names what is being committed.
unset GIT_DIR GIT_WORK_TREE

root="$(git rev-parse --show-toplevel)"
cd "$root"

step() { printf '\n== %s\n' "$*"; }

step "text hygiene"
uv run --no-project --quiet python -I scripts/check_text_hygiene.py

step "third-party actions are pinned"
uv run --no-project --quiet python -I scripts/check_action_pins.py

step "backend: ruff, format, mypy"
(
  cd backend
  uv run --quiet ruff check .
  uv run --quiet ruff format --check .
  uv run --quiet mypy
  step "scripts, hooks and analysis: ruff"
  uv run --quiet ruff check --config ../scripts/ruff.toml ../scripts ../.claude/hooks ../analysis
  uv run --quiet ruff format --config ../scripts/ruff.toml --check ../scripts ../.claude/hooks ../analysis
  if ! $is_fast; then
    step "backend: pytest"
    # --cov applies the coverage floor (`fail_under` in pyproject.toml), as CI does.
    uv run --quiet pytest -q --cov --cov-report=term:skip-covered
  fi
)

if ! $is_fast; then
  step "analysis: the notebooks run on the sample bundle"
  (cd analysis && uv run --quiet pytest -q)
fi

if [[ ! -d frontend/node_modules ]]; then
  # A fresh worktree has no node_modules. CI still runs these checks; `cd frontend; npm ci` enables them.
  step "frontend: SKIPPED (no frontend/node_modules here; run \`cd frontend && npm ci\`)"
  step "backend checks passed"
  exit 0
fi

step "frontend: generated API contract is current"
scripts/check_api_contract.sh

step "frontend: How it works facts are current"
scripts/check_how_it_works_facts.sh

step "frontend: lint, format, types"
(
  cd frontend
  npm run --silent lint
  npm run --silent format:check
  npm run --silent typecheck
  if ! $is_fast; then
    step "frontend: tests"
    npm test --silent
  fi
)

if $is_fast; then
  step "all checks passed (--fast: the test suites did not run)"
else
  step "all checks passed"
fi
