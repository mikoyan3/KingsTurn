#!/usr/bin/env bash
# Run the checks CI runs, on the host, and stop at the first failure.
#
#   scripts/check.sh          everything: hygiene, lint, format, types, backend and frontend tests
#   scripts/check.sh --fast   no test suites (the pre-commit hook runs this)
#
# Backend tests need the Compose database: `docker compose up -d db` (see docs/guides/local-development.md).
# `pipefail` matters: a check piped into `tail` once hid a failing mypy, and the commit went through.
set -euo pipefail

fast=false
[[ "${1:-}" == "--fast" ]] && fast=true

root="$(git rev-parse --show-toplevel)"
cd "$root"

step() { printf '\n== %s\n' "$*"; }

step "text hygiene"
python -I scripts/check_text_hygiene.py

step "backend: ruff, format, mypy"
(
  cd backend
  uv run --quiet ruff check .
  uv run --quiet ruff format --check .
  uv run --quiet mypy
  step "scripts and hooks: ruff"
  uv run --quiet ruff check --config ../scripts/ruff.toml ../scripts ../.claude/hooks
  uv run --quiet ruff format --config ../scripts/ruff.toml --check ../scripts ../.claude/hooks
  if ! $fast; then
    step "backend: pytest"
    uv run --quiet pytest -q
  fi
)

step "frontend: lint, format, types"
(
  cd frontend
  npm run --silent lint
  npm run --silent format:check
  npm run --silent typecheck
  if ! $fast; then
    step "frontend: tests"
    npm test --silent
  fi
)

step "all checks passed"
