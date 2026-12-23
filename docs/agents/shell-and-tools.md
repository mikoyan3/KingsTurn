# Shell and tools on the Windows machines

The gotchas Claude Code sessions here hit more than once (retro 2026-12-08). Each item is a fact the
environment does not tell you by itself.

## Editing files

- Edit source and docs with the Edit and Write tools. Inline `python - <<EOF`, `python -c` and
  `node -e` edits have written real NUL bytes, turned `\n` escapes into line breaks, run backticks as
  commands and dropped `\` line continuations. A PreToolUse hook reminds you when a command looks like
  one; `scripts/check_text_hygiene.py` (also in CI) fails on NUL bytes.
- Keep scripts for bulk mechanical changes over many files. Open files with `newline=""` there:
  Windows Python otherwise writes CRLF (`.gitattributes` normalises it on commit, but the diff is noisy).
- Golden JSON fixtures are single-line, so line-based `sed` silently matches nothing in them.
- After an Edit or Write of a `backend/**/*.py` file, a PostToolUse hook runs `ruff format` and
  `ruff check --fix` on it and reports what is left.

## Running checks

- `scripts/check.sh` runs what CI runs, on the host. `CLAUDE.md`, "How much to check", says when. The
  pre-commit hook runs its `--fast` part (no test suites) at every commit. Never pipe a check into
  `tail`/`head` before `&&`, as the pipe hides its exit code.
- Run `npm ci` in `frontend/` after a pull that changed `package-lock.json`, and in every new worktree. With some
  packages missing, the lint step fails on types it "could not resolve", and so does every commit. With no
  `node_modules` at all, `check.sh` skips the frontend and still exits 0: a run that says SKIPPED is not the
  full check.
- In a linked worktree Git runs hooks with `GIT_DIR` set, and then takes the current directory as the top of the
  work tree. `check.sh` unsets it (#248); a new hook that changes directory must do the same.
- Backend tests on the host: `docker compose up -d db`, then `cd backend; uv run pytest`. No database
  URL is needed: the tests default to the Compose `db` on `127.0.0.1:${POSTGRES_HOST_PORT:-5432}`.
  The Stockfish tests skip on the host (no `stockfish` binary); CI and the `api` container run them.
- Full parity run: `docker compose run --rm api uv run pytest`. The `api` service already mounts
  `backend/src` and `backend/tests`; add no `-v`.
- In a worktree, give Compose its own project and port so parallel sessions don't collide, and stop
  it when done:
  `docker compose -p kt<issue> up -d db` with `POSTGRES_HOST_PORT=5<issue>` set for both Compose and
  pytest, then `docker compose -p kt<issue> down -v`.
- `scripts/e2e.sh` needs the Chromium build of the installed Playwright version. When it is missing (a new
  machine, or after a Playwright update), run `npx playwright install chromium` in `frontend/` instead of
  skipping the browser tests.
- The frontend has Prettier (`npm run format`, checked in CI with `format:check`). Use it rather than
  passing Prettier flags by hand.

## Git Bash, PowerShell, gh and az

- Git Bash rewrites arguments that look like POSIX paths: `/subscriptions/...` (az) and `/app/...`
  (container paths) arrive mangled. Prefix such a command with `MSYS_NO_PATHCONV=1`.
- `az` in PowerShell turns warnings on stderr into a failed exit code. Run `az` from Bash, or add
  `--only-show-errors`.
- Use `gh ... --json <fields>` (with `--jq` in Bash, not PowerShell, where quoting breaks).
- Bash has no `pkill`. Stop a background server by its port from PowerShell:
  `Get-NetTCPConnection -LocalPort <port> | ForEach-Object { Stop-Process -Id $_.OwningProcess }`.
- `bootstrap-dev.ps1` installs the `containerapp`, `log-analytics` and `resource-graph` az
  extensions, so `az` never stops to ask for one.

## CI and merging

- After opening a PR, watch it with `gh pr checks <n> --watch --interval 30` (run it in the
  background) rather than asking the owner whether it is green, then squash-merge per CLAUDE.md
  rule 9. Check that the checks belong to the PR's head commit
  (`gh pr view <n> --json headRefOid,statusCheckRollup`): a status read right after a push can still
  show the previous commit's runs.

## Documentation lookups

- `microsoft_docs_search` returns 17–47k characters per call. When you know the page, use
  `microsoft_docs_fetch` on it; for open-ended searches, delegate to a subagent.

## Running the app without spending money

- The local stack makes no paid calls unless `KINGSTURN_FOUNDRY_ENDPOINT` is set: without it
  `POST /api/games` answers 503, and every screen still loads against the seeded configuration.
  `.claude/launch.json` starts the Compose stack for the browser pane (`web`).
