# Spec and tickets for the December 2026 standards audit (published)

**Published 2026-12-08:** the spec is [#146](https://github.com/mikoyan3/KingsTurn/issues/146), with its live
task graph. Ticket *n* below is issue **#(146 + n)**: ticket 1 is #147, and so on to ticket 26, #172.
All of them are sub-issues of #146, with native blocked-by links. **The GitHub issues are the source of
truth from here on.** This file is the record of what was published.

- **Part 1** was written to the `/to-spec` template and **Part 2** to the `/to-tickets` template.
- **Source of every finding:** `docs/reviews/2026-12-standards-audit.md`.

---

# Part 1: Spec

**Title:** Spec: Bring KingsTurn to its coding standards and architecture decisions (audit 2026-12)

## Problem Statement

I am building KingsTurn as the instrument for a bachelor's thesis, and a full audit (2026-12-08) checked
the whole codebase against `CODING_STANDARDS.md`, `CONTEXT.md` and the 27 ADRs. CI is green and the
hexagonal dependency rule holds. Even so, the audit found 33 MUST and 28 SHOULD breaches of the
standards, and one ADR that the code no longer follows. Several of them matter for the research, not
only for code quality:

- **The Tools can misinform an Agent about the rules.**
  - The Game ends in a draw on threefold repetition and the fifty-move rule.
  - The status line returned by the Observe and Calculate Tools does not, so `try_move` and
    `get_game_state` can tell an Agent it may play on in a position where the Game is over.
  - Any thesis claim about repetition draws is weakened until this is fixed and checked against stored
    Games.
- **Requests can stall Games.** Some API requests do synchronous database work on the event loop that
  the Game worker shares, so a request can stall a Game in progress.
- **The browser trusts every response.** API responses are cast to hand-written types without any check.
  When the backend changes, the UI can quietly show wrong data instead of failing loudly.
- **Errors are hard to act on.**
  - There is no single error shape, so neither the UI nor a script can react to a specific failure.
  - Some screens never show their error or empty states. For example, a failed Referee evaluation shows
    as "not evaluated yet".
- **Spend can be duplicated.** A retried request that queues Games can queue them twice and spend
  credit twice.
- **Some tests don't test.** A few tests prove "nothing happened" by sleeping, so on a slow runner they
  pass without checking anything.
- **The vocabulary has drifted in both directions.**
  - The code uses words the glossary says to avoid ("score", "toolbox").
  - The glossary and the architecture docs describe code that has since moved on.
- **The frontend is organised by file type.** Each new screen (#29, #30, #32, #33) adds to folders
  shared by every feature, which makes it harder for me, and for agents working tickets, to find and
  change one feature in isolation.

## Solution

After this work:

- **The Tools describe the end of the game exactly as the Game decides it**, and I know whether any
  stored Game was affected.
- **API requests never block a Game in progress.**
- **Every API error is one documented shape** with a stable machine-readable code. The UI shows a
  helpful message for each.
- **Every screen shows its loading, error and empty states**, and every control's accessible name
  includes its visible text.
- **The frontend's API types and runtime checks are generated from the backend's OpenAPI schema.** A
  response that doesn't match fails loudly, and CI fails when the generated files are stale.
- **The frontend is organised by feature**, with one entry point per feature that the linter enforces.
- **Queueing Games is safe to retry**, and the list endpoints are paginated.
- **The tests are deterministic and type-checked**, and the whole dependency rule is guarded by a test.
- **The code, API, UI and docs use the glossary's words.** The glossary, architecture map and ADRs
  describe the code as it is.
- **The rules CI doesn't enforce today become CI gates**: the strict tsconfig flags, a formatter,
  accessibility lint and type-aware lint. The audit's MUST findings can't come back unnoticed.

## User Stories

### Correctness of what an Agent is told

1. As a researcher, I want `try_move` into a threefold repetition to report the draw and its reason, so
   that an Agent is never told it may play on in a position where the Game ends.
2. As a researcher, I want `get_game_state` at the fifty-move point to report the draw, so that the
   Tools and the Game agree on every ending.
3. As a researcher, I want the Game, the Tools and the Referee's search to share one definition of
   "the Game is over", so that they cannot drift apart again.
4. As a researcher, I want the corrected Tool texts released as a new Tool set version and recorded in
   `experiments.md`, so that results before and after the fix are never mixed silently.
5. As a researcher, I want a check of the stored Games for positions where a Tool reported play-on in a
   drawn position, so that I know whether any existing result is affected.

### A Game is never slowed by the API

6. As a researcher, I want creating a Harness version, queueing a Game or requesting an evaluation to
   never block the Game worker, so that a running Game's latency measurements stay clean.
7. As a researcher, I want a test that proves a slow request does not delay the worker, so that this
   doesn't come back.
8. As a maintainer, I want the Game worker written against anyio as ADR-0015 decided, with the ADR
   amended for the two edges where asyncio is unavoidable, so that the decision and the code agree.

### Errors and validation at the boundaries

9. As a researcher, I want every API error to come back as RFC 9457 Problem Details with a stable
   `code`, so that the UI and my scripts can react to a specific failure.
10. As a researcher using the UI, I want each error shown as a helpful sentence without internal
    details, so that I know what to do next.
11. As a maintainer, I want domain errors mapped to HTTP errors in one place, so that a route never
    decides an HTTP status for a domain rule.
12. As a researcher, I want over-long system prompts, Turn message templates, reminders and Change
    notes rejected with a clear field message, so that the database and the Model never receive
    unbounded text.
13. As a researcher, I want a blank Change note rejected, as the glossary requires, so that every
    Harness version's lineage has a reason.
14. As a researcher, I want the Model's reply validated against a schema before KingsTurn uses it, so
    that a malformed Provider reply becomes a recorded Infrastructure event and not an unhandled error.
15. As a maintainer, I want no `Any` in the ports' public signatures, so that the type checker
    protects the seams.
16. As a maintainer, I want every broad exception catch narrowed to the exceptions that can actually
    happen, so that a programming error is never filed as an expected failure.

### Trustworthy UI

17. As a researcher, I want the Harnesses screen to say so when there are no Harness versions, so that
    an empty list doesn't look broken.
18. As a researcher, I want the comparison panel to show that it is loading, so that I don't think the
    comparison failed.
19. As a researcher, I want the Game viewer to say when loading the Evaluation sets failed, so that a
    failure isn't shown as "not evaluated by the Referee yet".
20. As a researcher, I want a failed "Stop after current Game" or resume to show an error in the queue
    status line, so that I never believe the queue stopped when it didn't.
21. As a screen-reader user, I want the accessible name of "New version from this" and "Export JSON" to
    contain their visible text, so that voice control and screen readers match what I see.
22. As a researcher, I want comparison rows keyed by their content, so that rows never swap state when
    the comparison changes.
23. As a researcher, I want any response that doesn't match the API contract to fail loudly with a
    clear message, so that the UI never shows wrong data.

### One API contract

24. As a maintainer, I want the frontend's API types and response schemas generated from the backend's
    OpenAPI schema, so that the contract is defined once.
25. As a maintainer, I want CI to fail when the generated client is stale, so that a backend change
    can't silently break the UI.
26. As a maintainer, I want the frontend's state types to make impossible states unrepresentable (a
    Turn with a Move has no Forfeit reason; an Evaluation is centipawns *or* mate), so that rendering
    code needs no guesswork.
27. As a maintainer, I want every union handled exhaustively, so that adding a Turn outcome is a
    compile error everywhere it matters.

### Safe retries and growth

28. As a researcher, I want queueing a Game or Game pairs to accept an idempotency key, so that a
    retried request never queues the same Games twice or spends credit twice.
29. As a researcher, I want the Experiments, Harness versions and Evaluation-set lists paginated, so
    that the screens stay fast as the thesis data grows.

### Navigable code

30. As a maintainer (or an agent working a ticket), I want each frontend feature in its own folder with
    one entry point, so that I can change one feature without searching the whole tree.
31. As a maintainer, I want the linter to reject imports that reach into another feature's internals,
    so that the structure holds.
32. As a maintainer, I want route handlers that only validate, call one application function and
    respond, so that the business rules live in the application layer and are tested there.
33. As a maintainer, I want one repository per port, so that each persistence module changes for one
    reason.
34. As a maintainer, I want colour names, the clock type and "is the Game over" defined once in the
    domain, so that copies cannot disagree.
35. As a maintainer, I want the Opening book loaded at the edge and passed in, so that the domain does
    no I/O, as ADR-0002 says.
36. As a maintainer, I want meaningful literals (finish reasons, results, Tool names, limits) named, so
    that a reader knows what each value means.
37. As a maintainer, I want no code in `src` that only tests use, so that production code shows only
    what production does.

### Deterministic, type-checked tests

38. As a maintainer, I want tests that prove "the worker claimed nothing" to wait for real worker polls
    instead of sleeping, so that they can't pass without checking.
39. As a maintainer, I want no frontend test to depend on a real timer, so that the suite is
    deterministic.
40. As a maintainer, I want frontend tests to mock the network with MSW and shared default handlers, so
    that each test states only what differs.
41. As a maintainer, I want shared test builders and support modules, so that test data is typed and
    one copy changes in one place.
42. As a maintainer, I want mypy (strict) to check the backend tests, so that their type
    suppressions mean something.
43. As a maintainer, I want a test that enforces the whole dependency rule (domain → application →
    adapters, no SDKs inside), so that the architecture is guarded by more than review.
44. As a maintainer, I want a coverage floor at today's level, so that coverage can only go up.

### Gates and vocabulary

45. As a maintainer, I want `exactOptionalPropertyTypes`, a formatter check, jsx-a11y and type-aware
    lint in CI, so that the rules marked [tool] are actually enforced by tools.
46. As a researcher, I want the code, API and UI to say Evaluation, not "score", so that the thesis text
    and the data use one word.
47. As a maintainer, I want the Tools port named for what the glossary calls it, so that "toolbox" no
    longer appears.
48. As a reader of the docs, I want the glossary to list all five Tool call outcomes and the `skipped`
    validity, so that every stored value is defined.
49. As a reader of the docs, I want the architecture map and the amended ADRs to point to what is true
    now, so that I don't build on outdated statements.

## Implementation Decisions

- **The draw bug is fixed in the domain.** The domain's Game-ending function (with claimed draws)
  becomes the only rule for "is the Game over".
  - The Turn's Tools status line and the Game evaluation's search both use it.
  - The Tools' result texts are part of a Tool set version, so the Tool set version is bumped and the
    change is recorded in `experiments.md`.
- **Blocking calls in async handlers.** A handler that calls a synchronous repository becomes a plain
  (threadpool) handler, or calls through anyio's thread runner. No async handler makes a synchronous
  database call.
- **ADR-0015 is followed in the application layer and amended at the edges.**
  - The application layer uses anyio only.
  - The ADR is amended to allow asyncio for the lifespan's background task and inside the python-chess
    engine adapter, whose API is asyncio-based.
- **One error shape.**
  - Errors are RFC 9457 Problem Details (`application/problem+json`) with `type`, `title`, `status`,
    `detail` and a stable `code`.
  - Validation errors keep their field list as an extension member.
  - App-level exception handlers map application exceptions to codes. Routes raise no HTTP exceptions
    for domain rules.
  - A new ADR records the shape and the list of codes.
- **Typed dependencies.** HTTP dependencies (repositories, the clock, the Model client) are provided
  through typed FastAPI `Depends` functions in one public module. `app.state` is read only there. No
  module imports another module's private helpers.
- **Boundary validation.** Request text fields get maximum lengths; the values are recorded in
  `experiments.md`, since they bound Harness content. Change notes are stripped and must not be blank.
  List fields are bounded.
- **Provider replies.** A Pydantic model validates the Provider's chat-completion reply. A failure maps
  to the existing Infrastructure event kinds, with the same kinds and the same raw-response recording as
  today.
- **JSON in the ports.** A recursive `JsonValue` type replaces `Any` in the port signatures.
- **One render helper.** Turn-message rendering goes through one helper that catches the specific
  exceptions a template can raise. Both callers (preview and the Game runner) use it.
- **The generated API contract.** The frontend's API types and Zod schemas are generated from FastAPI's
  OpenAPI document by an npm script.
  - The generated files are committed, and CI regenerates them and fails on a difference.
  - The fetch helpers take a schema and return the parsed value.
  - An ADR records the generator choice.
  - The Tool set list is out of scope here; #143 covers it.
- **The feature-folder layout.** The frontend moves to:
  - an `app/` layer (shell, routing, error boundary, API status)
  - `features/<feature>/` folders, each with an `index.ts` entry point: games, harness-versions,
    queue, experiments, and later models, spending and compare
  - `shared/` (the API client, formatting helpers, the Page layout, the shadcn primitives)
  - `test/` (setup, MSW handlers, fixtures)

  `TurnBudget` belongs to harness-versions. A `no-restricted-imports` rule forbids deep imports into a
  feature. The kingsturn-ui skill and the architecture doc describe the layout.
- **Frontend gates.** Both tsconfigs get `strict`, `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`. Prettier formats the frontend, in one formatting-only commit, and CI
  checks it. ESLint adds `jsx-a11y` (recommended) and `typescript-eslint` `strictTypeChecked`.
- **Idempotent queueing.**
  - The two queueing POSTs accept an `Idempotency-Key` header. The key and the response it produced
    are stored, so a repeat returns the first response.
  - This is an expand-only schema change (ADR-0018). An ADR records it.
  - List endpoints take `limit` and a cursor, with defaults that keep today's UI unchanged.
- **Thin handlers.** The rules about an Experiment's members and its Agents move from the route into the
  application's queueing function, which raises domain exceptions. Existence checks use a light query,
  not a full Game read. The Foundry HTTP client is closed in the lifespan. The Stockfish path comes only
  from Settings.
- **Repositories per port.** The SQL repository is split into one class per port (Games, Game queue,
  Evaluations, spend), sharing a session factory. The composition root wires each one.
- **Domain helpers.**
  - One colour-name helper (or `Side` type) and one `Clock` alias.
  - The Opening book is loaded by an adapter or the composition root and passed to the Turn's Tools.
  - The pure chess helpers used by the Tools move to the domain.
  - Frozen dataclasses hold tuples, not lists.
- **Named values.** `FinishReason` and `GameResult` enums and named Tool-name and limit constants
  replace the meaningful literals. The test-only queueing port method and the truncate helper leave
  `src`.
- **Renames are expand–contract** (wide refactor), because the API JSON is a public contract and the web
  and API Container Apps deploy separately.
  - **Expand:** domain `Score` becomes `Evaluation`, and the `Toolbox` port becomes `TurnTools`. The API
    adds `evaluation`-named fields beside the old ones, which are marked deprecated in OpenAPI.
  - **Migrate:** the frontend moves to the new names.
  - **Contract:** the old fields are removed.
- **No `CONTEXT.md` term changes meaning.** The glossary gains "Note written" (the fifth Tool call
  outcome) and the `skipped` validity. ADR-0019 and ADR-0021 get "Amended by" lines, and the
  architecture map is refreshed.

## Testing Decisions

- **What a good test is here:** it checks behaviour through the highest available seam, the way a
  caller sees it. It must keep passing through a refactor that doesn't change behaviour. No test reaches
  into private helpers or ORM rows when an API exists for the same thing.
- **Seams**, existing ones preferred, the highest that fits:
  1. **The HTTP API against real Postgres** (the existing API tests with `KINGSTURN_TEST_DATABASE_URL`).
     For: the error shape, input bounds, idempotent queueing, pagination, thin handlers, and the
     "no blocking" story (a gated fake repository holds a request while the worker is observed to keep
     polling).
  2. **The Turn's Tools, through the in-process MCP Tool server.** This is the existing seam of the
     Tool tests and the golden Tool texts. For: the draw bug, and the proof that the Tool texts are
     otherwise unchanged by the domain-helper work.
  3. **The repository contract tests** (run against both the in-memory and the Postgres adapters). For:
     the repository split. These tests must pass unchanged.
  4. **The Game worker with fakes** (`FakeModelClient`, `FakeClock`), plus a new poll signal. For: anyio
     in the worker, and deterministic "claimed nothing" tests.
  5. **The page rendered through `<App>` with the network mocked by MSW.** MSW is new; it replaces the
     hand-rolled `fetch` stubs. For: every UI story, the generated-client migration, and the feature
     moves, whose existing page tests must pass unchanged.
  6. **The import-graph test** (the existing dependency-rule test), extended to the whole rule and to
     "no asyncio in application".
  7. **The Foundry client with `httpx.MockTransport` and the recorded fixtures**, for Provider-reply
     validation.
- **Prior art:**
  - the golden characterization test of `GET /api/games/{id}`
  - the repository contract tests
  - the Foundry recorded-fixture tests
  - the queue-status-line tests that already use the exported poll constant
  - the HarnessesPage tests that query by role
- **New behaviour is test-first** (`/tdd`). Pure moves and renames rely on the existing suite staying
  green, plus the generated-client staleness check.

## Out of Scope

- The PREFER items and smells listed in the audit report.
- Server-side authentication. ADR-0013 decides it is not needed; that decision is not reopened here.
- Serving Tool sets from the API (#143).
- New screens (#29, #30, #32, #33). They will be built in the new layout once it lands.
- Rewriting history for the non-conventional commit `a0842af`.
- Deciding whether ARCH-1 (package entry points) and the `slots=True` part of PY-5 apply to the Python
  code. That is the owner's call (ticket 21); its refactor, if any, is a later ticket.

## Further Notes

- **The full audit with file references:** `docs/reviews/2026-12-standards-audit.md`. The journal entry
  of 2026-12-08 captures the reasoning and the surprises.
- **Ordering:** the draw bug (ticket 1) is the only finding that touches experiment results, so it
  comes first, ahead of the MUST-level hygiene. The frontend move (ticket 9) should land before the open
  screen tickets add more files to the old layout.

---

# Part 2: Tickets

Tickets are listed blockers first. Each will be published as a sub-issue of the spec, in this order,
using the to-tickets issue template. In the "Blocked by" column, numbers refer to the tickets below.
All tickets are `ready-for-agent` unless noted.

| # | Ticket | Blocked by | Labels |
| --- | --- | --- | --- |
| 1 | The Tools announce draws the Game claims (threefold, fifty-move) | — | type:bug, area:backend, area:mcp, priority:high |
| 2 | API requests never block a Game in progress | — | type:bug, area:backend, priority:high |
| 3 | The Game worker runs on anyio, and ADR-0015 is amended for the edges | — | type:chore, area:backend, area:docs |
| 4 | Typed HTTP dependencies and one injected clock (prefactor) | 2 | type:chore, area:backend |
| 5 | Every API error is Problem Details with a code, and the UI shows it | 4 | type:feature, area:backend, area:frontend, priority:high |
| 6 | Harness version and queue requests are bounded; a blank Change note is refused | 5 | type:feature, area:backend, area:frontend |
| 7 | The Provider's reply is validated by a schema; the ports carry JSON, not Any | — | type:chore, area:backend, area:ai |
| 8 | Named values, one Turn-message render helper, and no test-only code in src | — | type:chore, area:backend |
| 9 | Frontend organised by feature, with enforced entry points | — | type:chore, area:frontend, priority:high |
| 10 | The frontend API client is generated from OpenAPI and validates every response | 5, 9 | type:feature, area:frontend, area:backend |
| 11 | Every screen shows its loading, error and empty states, with accessible names that match | 9 | type:feature, area:frontend |
| 12 | Frontend CI gates: strict tsconfig flags, Prettier, jsx-a11y, type-aware lint | 9 | type:chore, area:frontend |
| 13 | Frontend state types make impossible states unrepresentable | 10 | type:chore, area:frontend |
| 14 | Backend "claimed nothing" tests wait for worker polls, not the clock | 3 | type:chore, area:backend |
| 15 | Frontend tests on MSW with shared fixtures and no real timers | 9 | type:chore, area:frontend |
| 16 | Backend test support modules, builders, and one behaviour per test | 14 | type:chore, area:backend |
| 17 | mypy checks the tests; a test guards the whole dependency rule; coverage floor | 3, 16 | type:chore, area:backend |
| 18 | Route handlers are thin; queueing rules live in the application | 5 | type:chore, area:backend |
| 19 | One repository per port | 8, 18 | type:chore, area:backend, area:data |
| 20 | Queueing Games is idempotent and list endpoints are paginated | 10, 18 | type:feature, area:backend, area:frontend, area:data |
| 21 | Decide: do ARCH-1 entry points and `slots=True` apply to the Python code? | — | type:spike, area:backend, area:docs, **ready-for-human** |
| 22 | One definition of colours, the clock type and chess helpers; the Opening book is loaded at the edge | 1 | type:chore, area:backend |
| 23 | Expand: Evaluation and Turn Tools names in the backend, with new API fields beside the old | 18 | type:chore, area:backend |
| 24 | Migrate: the frontend uses the Evaluation fields | 10, 23 | type:chore, area:frontend |
| 25 | Contract: remove the deprecated score fields | 24 | type:chore, area:backend |
| 26 | The glossary, architecture map and ADR pointers describe the code as it is | — | type:docs, area:docs |

**Frontier at publish:** tickets 1, 2, 3, 7, 8, 9, 21 and 26 can start at once.

## Ticket bodies

Each body below is in the issue template's form. Every published issue starts with
`## Parent` → `#<spec>` (left out here), and ends with this line: "Definition of Done: see `CLAUDE.md`
(tests first, CHANGELOG, docs, journal, experiments.md where relevant)."

### 1. The Tools announce draws the Game claims (threefold, fifty-move)

**What to build:** when a position is drawn by threefold repetition or the fifty-move rule, both
`try_move` and `get_game_state` report the draw and its reason, exactly as the Game would end it.
Today they report "X to move". The Game, the Tools and the Referee's search share one domain rule for
"is the Game over". The changed Tool texts are released as a new Tool set version, and the stored Games
are checked for the affected situation.

**Acceptance criteria**

- [ ] Tests at the Tool-server seam, written first and red before the fix: `try_move` into a threefold
      repetition, and `get_game_state` at the fifty-move point, report a draw with its reason.
- [ ] The Game evaluation's search uses the same domain rule.
- [ ] The Tool set version is bumped, and the change is recorded in `experiments.md` with the reason.
- [ ] A query over the stored Games reports any Turn where a Tool reported play-on in a drawn position.
      The result goes in the journal entry.
- [ ] The golden Tool texts are otherwise unchanged.

**Blocked by:** none (can start immediately).

### 2. API requests never block a Game in progress

**What to build:** creating a Harness version, queueing a Game and requesting an evaluation do their
database work off the event loop. While such a request is in flight, the Game worker keeps polling and
playing.

**Acceptance criteria**

- [ ] An API test with a gated fake repository holds a request open and shows that the worker still
      polls meanwhile.
- [ ] No async route handler makes a synchronous repository call.

**Blocked by:** none (can start immediately).

### 3. The Game worker runs on anyio, and ADR-0015 is amended for the edges

**What to build:** the Game worker sleeps and offloads work with anyio. ADR-0015 is amended so that
asyncio is allowed only for the lifespan's background task and inside the python-chess engine adapter.

**Acceptance criteria**

- [ ] The application layer imports no `asyncio`, and the dependency-rule test enforces it.
- [ ] The worker's tests pass unchanged.
- [ ] ADR-0015 carries a dated amendment with the reason.

**Blocked by:** none (can start immediately).

### 4. Typed HTTP dependencies and one injected clock (prefactor)

**What to build:** prefactor work so the error-shape and thin-handler tickets are easy. Every route
gets its repositories, clock and Model client through typed `Depends` providers in one public module.
No HTTP module imports another module's private helpers, and every timestamp a route writes comes from
the injected clock.

**Acceptance criteria**

- [ ] `app.state` is read only inside the providers module.
- [ ] No route calls the wall clock directly. A test with a fixed clock shows that a queued Game's
      timestamp comes from the injected clock.
- [ ] The API behaviour is unchanged, and the existing API tests pass.

**Blocked by:** 2.

### 5. Every API error is Problem Details with a code, and the UI shows it

**What to build:** every API error, validation errors included, comes back as RFC 9457 Problem
Details with a stable `code`. Application exceptions are mapped to HTTP responses in one place. The
frontend reads the new shape and shows a helpful sentence for each error.

**Acceptance criteria**

- [ ] API tests cover each existing error (no database, no Model client, no such Experiment / Agent /
      Game / Harness version, cannot schedule, not in the Experiment, and validation) and assert the
      status, content type and `code`.
- [ ] No route raises an HTTP exception for a domain rule.
- [ ] Page tests show the UI's message for a 404, a 409, and a 422 with field errors.
- [ ] An ADR records the shape and the list of codes. The OpenAPI documentation shows the error model.

**Blocked by:** 4.

### 6. Harness version and queue requests are bounded; a blank Change note is refused

**What to build:** over-long system prompts, Turn message templates, no-tool-call reminders and
Change notes are refused with a field message. So are blank Change notes and oversized Agent lists.
The Harness version form shows the field message from the API and limits the length at input.

**Acceptance criteria**

- [ ] API tests for each limit and for a blank (whitespace-only) Change note, returning 422 with the
      field.
- [ ] A page test shows the field error on the form.
- [ ] The limits are recorded in `experiments.md`.

**Blocked by:** 5.

### 7. The Provider's reply is validated by a schema; the ports carry JSON, not Any

**What to build:** a Pydantic model validates the Provider's chat-completion reply. A malformed reply
becomes the same Infrastructure event as today, with the raw response kept. The ports type Tool
arguments and parameters as JSON values, not `Any`. The Foundry client catches named credential errors
only.

**Acceptance criteria**

- [ ] The recorded-fixture tests pass.
- [ ] New tests: a reply missing `choices`, a reply with wrongly typed usage, and a credential failure
      each map to the expected event kind.
- [ ] No `Any` in the ports' public signatures. No `except Exception` in the Foundry client.

**Blocked by:** none (can start immediately).

### 8. Named values, one Turn-message render helper, and no test-only code in src

**What to build:**

- Meaningful literals become named enums or constants: the finish reason, results, Tool names, the
  `<tool_result>` tags, the truncation and timeout limits.
- One helper renders a Turn message and catches the specific template errors. Preview and the Game
  runner both use it.
- The queueing port method that only tests use, and the test-only truncate helper, move out of `src`.
- Every type suppression states its reason.

**Acceptance criteria**

- [ ] A bad template is refused the same way at preview and at Game start, with a test for each.
- [ ] No `queue_game` in any port or adapter. The tests use the production path or a test helper.
- [ ] No string-built SQL in `src`.
- [ ] Every `# type: ignore[code]` in `src` has a reason.

**Blocked by:** none (can start immediately).

### 9. Frontend organised by feature, with enforced entry points

**What to build:** the frontend moves to `app/`, `features/{games, harness-versions, queue,
experiments}/` (each with an `index.ts`), `shared/` and `test/`. `TurnBudget` moves to
harness-versions. A lint rule forbids imports into another feature's internals. Nothing changes for the
user.

**Acceptance criteria**

- [ ] All existing tests pass, moved with their features.
- [ ] `no-restricted-imports` rejects deep feature imports, and CI runs it.
- [ ] The kingsturn-ui skill and `docs/architecture/README.md` describe the layout.

**Blocked by:** none (can start immediately). Land it before #29, #30, #32 and #33 add screens.

### 10. The frontend API client is generated from OpenAPI and validates every response

**What to build:**

- An npm script generates the API types and Zod schemas from the backend's OpenAPI document. CI fails
  when they are stale.
- Every fetch helper takes a schema and returns the parsed value. A response that doesn't match shows
  the screen's error state with a clear message.
- The hand-written API types are deleted.

**Acceptance criteria**

- [ ] No `as T` in the API client. The hand-written response types are gone.
- [ ] A page test serves a response that breaks the contract and sees the error state.
- [ ] The CI staleness check fails on a deliberately changed backend model in a test PR, or in a
      scripted check.
- [ ] An ADR records the generator.

**Blocked by:** 5, 9.

### 11. Every screen shows its loading, error and empty states, with accessible names that match

**What to build:**

- The Harnesses screen says when there are no Harness versions.
- The comparison panel shows that it is loading.
- The Game viewer says when loading the Evaluation sets failed.
- The queue status line shows a failed stop or resume.
- "New version from this" and "Export JSON" keep their visible text in their accessible name.
- Comparison rows have stable keys.
- The chart style injection carries a comment explaining why it is safe.

**Acceptance criteria**

- [ ] One page test per state, querying by role or label.
- [ ] Accessible-name tests for both buttons.
- [ ] No index keys on lists that change.

**Blocked by:** 9.

### 12. Frontend CI gates: strict tsconfig flags, Prettier, jsx-a11y, type-aware lint

**What to build:** both tsconfigs carry the full strict set (`exactOptionalPropertyTypes`,
`noUncheckedIndexedAccess`). Prettier formats the frontend in one formatting-only commit, and CI
checks it. ESLint adds `jsx-a11y` (recommended) and `strictTypeChecked`. Every new finding is fixed,
and no rule is disabled for a whole file.

**Acceptance criteria**

- [ ] `npm run lint`, `npm run typecheck` and `npm run format:check` pass, and all three run in CI.
- [ ] The formatting commit is separate from the behaviour fixes.

**Blocked by:** 9.

### 13. Frontend state types make impossible states unrepresentable

**What to build:**

- An Evaluation is centipawns or mate. A Turn is a Move, a Forfeit or an abort, each with only its own
  fields. A Game's result exists only once it has ended.
- Unions are handled with exhaustive switches. Exported hooks and components declare their return
  types, and props are read-only.
- The Game viewer's selection logic is a hook. The Harness version form validates with the generated
  schema.
- Unneeded memoisation, the remaining casts, the unused exports and the copied `words` helper are
  removed, and `submit_move` is a named constant.

**Acceptance criteria**

- [ ] A Turn outcome that isn't handled is a compile error, demonstrated by a type test.
- [ ] An empty number field in the form is an error, not 0, with a test.
- [ ] No `as` outside `as const` and vendored UI code.
- [ ] The existing page tests pass.

**Blocked by:** 10.

### 14. Backend "claimed nothing" tests wait for worker polls, not the clock

**What to build:**

- The Game worker exposes a poll signal. The queue and spending-cap tests wait for N polls instead of
  sleeping.
- The worker tests get their clock from a function-scoped fixture.
- The API test helper creates its Harness version through the API.

**Acceptance criteria**

- [ ] No `time.sleep` in the tests.
- [ ] Removing the claim guard makes the "claimed nothing" tests fail; checked once by hand and noted
      in the PR.

**Blocked by:** 3.

### 15. Frontend tests on MSW with shared fixtures and no real timers

**What to build:**

- MSW serves shared default handlers (a healthy API, an idle queue), and each test overrides only what
  differs.
- No test waits on a real timer.
- Tests use the exported poll constants and an `nth()` helper instead of casts.
- The tests that check several behaviours are split.

**Acceptance criteria**

- [ ] No `vi.stubGlobal('fetch', …)` and no `setTimeout` in tests.
- [ ] One typed fixture per API resource, under `test/`.
- [ ] The suite passes when run three times in random order.

**Blocked by:** 9.

### 16. Backend test support modules, builders, and one behaviour per test

**What to build:**

- The copied test helpers (the clock, `FOOLS_MATE`, the app-client builder) move to support modules
  next to the fakes, and no test module imports another test module.
- The repository contract tests build Tool call records through a typed builder.
- The tests that check several behaviours are split.

**Acceptance criteria**

- [ ] No `from test_… import` in the tests.
- [ ] The contract test literals are replaced by builders.
- [ ] The suite passes.

**Blocked by:** 14.

### 17. mypy checks the tests; a test guards the whole dependency rule; coverage floor

**What to build:**

- mypy (strict) runs over the tests in CI.
- The dependency-rule test enforces: domain imports nothing from application, adapters or SDKs
  (python-chess allowed); application imports only domain and its own ports.
- A coverage floor is set at today's level.

**Acceptance criteria**

- [ ] mypy passes over `src` and the tests, and each remaining suppression has a code and a reason.
- [ ] A deliberate bad import in a scratch run fails the dependency test, noted in the PR.
- [ ] `fail_under` is set.

**Blocked by:** 3, 16.

### 18. Route handlers are thin; queueing rules live in the application

**What to build:**

- The rules about an Experiment's members and its Agents for a single Game move into the application's
  queueing function, which raises domain exceptions.
- Routes only validate, call one function and respond.
- Existence checks use a light query.
- The Foundry HTTP client is closed at shutdown, and the Stockfish path comes only from Settings.

**Acceptance criteria**

- [ ] Application-level tests for the membership and Agent rules. The API tests pass unchanged.
- [ ] Requesting evaluations for an unknown Game doesn't read the Game's Turns.
- [ ] A lifespan test shows the client closed.

**Blocked by:** 5.

### 19. One repository per port

**What to build:** the SQL repository is split into one class per port (Games, Game queue,
Evaluations, spend) over a shared session factory. The composition root wires each one, and the
response models leave the Games router module. Behaviour is unchanged.

**Acceptance criteria**

- [ ] The repository contract tests pass unchanged against each new class.
- [ ] No persistence module is over ~300 lines without a stated reason.

**Blocked by:** 8, 18.

### 20. Queueing Games is idempotent and list endpoints are paginated

**What to build:**

- Queueing a Game or Game pairs accepts an `Idempotency-Key`. A repeat with the same key returns the
  first response and queues nothing.
- The frontend sends a key for each user action.
- The Experiments, Harness versions and Evaluation-set lists take `limit` and a cursor. The defaults
  keep today's screens unchanged.

**Acceptance criteria**

- [ ] API tests: the same key twice queues once; a different key queues again; paging returns every
      item exactly once.
- [ ] Expand-only migration (ADR-0018).
- [ ] An ADR records the idempotency design.
- [ ] The generated client is regenerated.

**Blocked by:** 10, 18.

### 21. Decide: do ARCH-1 entry points and `slots=True` apply to the Python code? (ready-for-human)

**What to build:** a decision recorded in `CODING_STANDARDS.md` (and an ADR if the standard changes).
The question: should Python callers import from package entry points, and should internal dataclasses
use `slots=True`? Or should the standard say otherwise for Python? Both patterns are repo-wide today and
were recorded as "noted (consistency wins)".

**Acceptance criteria**

- [ ] The decision and its reasoning are recorded.
- [ ] If the answer is "refactor", a follow-up `ready-for-agent` ticket is filed.

**Blocked by:** none (can start immediately).

### 22. One definition of colours, the clock type and chess helpers; the Opening book is loaded at the edge

**What to build:**

- Colour names come from one domain helper or `Side` type, and the clock type is one alias.
- The pure chess helpers the Tools use (material, occurrences, attackers) live in the domain.
- The Opening book is loaded by an adapter or the composition root and passed to the Turn's Tools.
- Frozen dataclasses hold tuples.
- The Tools' texts don't change.

**Acceptance criteria**

- [ ] The golden Tool-text tests pass unchanged.
- [ ] The domain performs no file I/O.
- [ ] Unit tests for the moved chess helpers.

**Blocked by:** 1.

### 23. Expand: Evaluation and Turn Tools names in the backend, with new API fields beside the old

**What to build:**

- The domain's `Score` becomes `Evaluation`, and the `Toolbox` port becomes `TurnTools`.
- The Evaluation-set API returns `evaluation`-named fields beside the old `score` ones, which are marked
  deprecated in OpenAPI.

**Acceptance criteria**

- [ ] API tests assert both field sets, with equal values.
- [ ] No "score" or "toolbox" in backend identifiers other than the deprecated fields.

**Blocked by:** 18.

### 24. Migrate: the frontend uses the Evaluation fields

**What to build:** the frontend's types, components and copy read the new `evaluation` fields. Nothing
in the UI says "score".

**Acceptance criteria**

- [ ] The client is regenerated, and the page tests pass using the new fields only.

**Blocked by:** 10, 23.

### 25. Contract: remove the deprecated score fields

**What to build:** the old `score`-named fields leave the API.

**Acceptance criteria**

- [ ] The API tests assert the old fields are absent.
- [ ] The client is regenerated.
- [ ] The CHANGELOG notes the breaking change.

**Blocked by:** 24.

### 26. The glossary, architecture map and ADR pointers describe the code as it is

**What to build:**

- `CONTEXT.md` lists the five Tool call outcomes (adding Note written) and defines the `skipped`
  validity.
- The architecture map lists today's modules and routers, and says Experiment and Game instead of
  "Run".
- ADR-0019 and ADR-0021 carry "Amended by ADR-0026" and "Amended by ADR-0022" lines.

**Acceptance criteria**

- [ ] Every statement checked against the code at the time of merge.
- [ ] Docs only.

**Blocked by:** none (can start immediately).
