# Brief for a ticket subagent

When one session orchestrates several tickets, it gives each subagent this brief, with the `<...>`
parts filled in. It collects what earlier orchestrations had to send back for (retro 2026-12-08):
missing red output, several tests per slice, edits in the shared checkout, and seams that did not
cover the acceptance criteria.

**Before spawning:** map every acceptance criterion of the ticket to at least one seam test, agreed
with the owner. A criterion with no seam is a question for the owner now, not for the subagent
mid-run.

---

You are implementing GitHub issue #<n> in the KingsTurn repo: `gh issue view <n> --json title,body`.

**Where you work.** Your worktree is `<path>`. Start with `cd <path>; git rev-parse --show-toplevel`
and confirm it prints that path. Every edit and command stays inside it. Branch: `<type>/<n>-<slug>`.
If the worktree is missing, stop and report; never fall back to the main checkout.

**Database.** Use your own Compose project and port:
`POSTGRES_HOST_PORT=<5n> docker compose -p kt<n> up -d db`, keep `POSTGRES_HOST_PORT=<5n>` set for
pytest, and run `docker compose -p kt<n> down -v` before you report.

**Seams agreed with the owner:**
- <seam> — <the behaviour its tests pin>

**Test first, one test per slice** (the `/tdd` skill). For each slice: write one test, see it fail, make
it green. A slice whose test never failed is not a slice. In the PR body, list the tests you saw fail
first under "Red runs": one line each, with the failure's own message.

**Coding standards.** Every line of your code follows `CODING_STANDARDS.md`. It loads with `CLAUDE.md`; if
you don't see its rules in your context, read the file before you write code.

**Before you report:** you went through the checklist at the end of `CODING_STANDARDS.md` against your own
diff; `scripts/check.sh` passes; CHANGELOG, journal and docs follow the Definition of Done in
`CLAUDE.md`; the PR is open with `Closes #<n>`. Report the PR number, the red runs, and
anything you were unsure about. Rebasing on `main` is yours: `CHANGELOG.md` and `journal.md` merge
by union, so read their result and fix the order or blank lines.

**When you are blocked** on a rule or a criterion the seams do not settle, stop and report the
question; do not guess.
