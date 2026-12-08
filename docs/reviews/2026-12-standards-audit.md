# Standards audit, December 2026

**Date:** 2026-12-08 · **Commit:** `a0842af` (`main`) · **Kind:** read-only full audit. No source code was changed.

## How it ran

- **Method:** the `code-review` skill (two axes: Standards and Spec), adapted for a whole-codebase audit.
- **Fixed point:** the empty tree `4b825dc6`, so every tracked file counts as changed. That is 294 files and about 49.6k lines, of which about 18k are hand-written source.
- **Scope rule:** the Scope rule in `CODING_STANDARDS.md` ("review only the changed code") was overridden: everything is in scope. All its other rules applied as written: the severities, "consistency with the file wins", the **[tool]** rule and the smell-baseline overrides.
- **Standards axis:** four parallel reviewers, one per area. Each was given all of `CODING_STANDARDS.md` plus the skill's smell baseline, and read its files directly:
  1. backend domain and application
  2. backend adapters and entry points
  3. `frontend/src`
  4. backend and frontend tests
- **Spec axis:** a fifth, separate reviewer checked the code against `CONTEXT.md`, every ADR (0001–0027) and `docs/architecture/README.md`. Its findings are not merged or reranked with the Standards findings.
- **Verification:** the headline claims were re-checked by hand before this report was written, including every MUST item quoted in the summary and the behaviour bug below.

### Checks run once (all green)

| Check | Result |
| --- | --- |
| `docker compose run --rm api uv run ruff check .` | All checks passed |
| `docker compose run --rm api uv run ruff format --check .` | 118 files already formatted |
| `docker compose run --rm api uv run mypy` | Success: no issues found in 78 source files |
| `cd frontend && npm run lint` | No problems |
| `cd frontend && npm run typecheck` | No errors |
| *Extra:* `tsc -p tsconfig.app.json --exactOptionalPropertyTypes` | **1 error**, at `src/api/client.ts:12` (`signal: AbortSignal \| undefined` → `RequestInit`) |

The extra check shows the TS-1 gap (below) is cheap to close: turning the flag on breaks one line.

### The most important finding is a behaviour bug, not a style issue

The Tools describe the end of the game differently from the Game itself:

- The Game ends with `board.outcome(claim_draw=True)` (`domain/chess_rules.py:383`).
- The status line that the Observe and Calculate Tools give the Agent comes from `board.outcome()` with no claim (`application/turn_tools.py:278`). Its `DRAW_REASONS` table (`:268-273`) knows only fivefold repetition and the 75-move rule.

So in a threefold-repetition or fifty-move position, `try_move` and `get_game_state` tell the Agent "White to move", while the Game actually ends there as a draw. The Agent is misinformed about the rules it plays under, and that bears on any thesis claim about draws by repetition. It is filed under GEN-5 below, but it deserves a `type:bug`.

---

## Standards

Every finding is listed as: `file:line`, then **RULE (severity)**, then what is wrong and a one-line fix. Paths are relative to `backend/src/kingsturn/` or `frontend/src/` unless written in full.

An item marked *noted (consistency wins)* breaks a rule, but the pattern is established throughout the code. Under `CODING_STANDARDS.md` it is recorded, not counted as a violation, and the fix is a separate refactor or a decision about the standard.

### Backend: domain and application

The dependency rule holds:
- The domain imports nothing from application or adapters.
- The application imports only the domain.
- There are no import cycles.
- No SQLAlchemy, FastAPI, httpx, OpenAI, Azure, MCP or Pydantic import appears in either layer. python-chess is approved for the rules by ADR-0002.

The following are clean: no `print`, no `TODO`, no `# type: ignore`, no un-injected clock, no `os.path`, no `time.sleep`.

The `except Exception` sites in `agent_loop`, `game_lifecycle`, `game_runner:289` and `game_worker` log the error and are documented fault boundaries (ADR-0016), so they are not counted.

#### MUST

- `application/ports/tools.py:73` and `application/ports/model_client.py:22` — **PY-4 (MUST)**
  - Problem: `Any` in public port signatures (`arguments: Mapping[str, Any]`, `parameters: Mapping[str, Any]`).
  - Fix: add a recursive `JsonValue` alias and use it in both places.
- `application/game_runner.py:320` — **PY-7 (MUST)**
  - Problem: `except Exception as error:` around `render_turn_message`. The same call is caught with `(KeyError, IndexError)` and `(ValueError, AttributeError)` in `harness_versions.py:95-99`, so the two copies have drifted apart.
  - Fix: one shared helper that catches the specific set.
- `application/ports/games.py:123` — **GEN-6 (MUST)**
  - Problem: the port method `queue_game(...)` has no production caller. Production uses `queue_games`, and the adapter version `repositories.py:228-261` also skips the Seed.
  - Fix: drop it from the port and move it to a test helper.
- Magic values with meaning — **GEN-8 (MUST)**. Fix: `FinishReason`/`GameResult` enums and Tool-name constants.
  - `agent_loop.py:196`: `finish_reason == "stop"`
  - `chess_rules.py:392`: `"1-0"`/`"0-1"`
  - `game_lifecycle.py:231`: `"*"`
  - `harness_versions.py:82`: `"write_note" in names`
  - `harness_versions.py:79`: `side_to_move="Black"`, which can be derived from the board
  - `chess_rules.py:242`: fallback `"Nhg3"`
  - `text_protocol.py:340,355`: `<tool_result>` tags as literals
- *Noted (consistency wins)* — **PY-5 (MUST)**
  - Problem: none of the 66 internal dataclasses (`domain/chess_rules.py:33`, `domain/turns.py:65` and elsewhere) sets `slots=True`.
  - Fix: one separate refactor PR, or relax the rule.
- *Noted (consistency wins)* — **ARCH-1 (MUST)**
  - Problem: callers import modules directly (`kingsturn.domain.chess_rules`, `kingsturn.application.ports.games`), and the package `__init__.py` files hold only docstrings.
  - Fix: decide whether ARCH-1 means "module" or "package" for Python here, and record the decision in `CODING_STANDARDS.md`.

#### SHOULD

- **GEN-5 (SHOULD), behaviour bug.** The "is the Game over" rule exists three times, and the copies disagree:
  - `chess_rules.game_outcome` (`:383`, with `claim_draw=True`)
  - `turn_tools._status` (`:276-284`, with no claim)
  - `game_evaluation._search` (`:240-245`)

  See the bug above. Fix: base all three on `game_outcome`.
- **GEN-5 (SHOULD).** Colour-to-name conversion is copied in 4 or more places, and the copies already differ in case. Fix: one domain helper.
  - `turn_tools.py:228` `_side()` gives `"White"`
  - `game_runner.py:313`
  - `harness_versions.py:79`
  - `turns.py:209` gives `"white"`
  - `adapters/http/evaluations.py:51`
- **GEN-5 (SHOULD).** The clock type is declared three times: `game_lifecycle.py:71`, `game_evaluation.py:32` and inline at `harness_versions.py:112`. Fix: one `Clock` alias.
- **GEN-9 / PY-11 (SHOULD).** `domain/opening_book.py:98-106` reads package files inside the domain, which ADR-0002 describes as having "no I/O". It is a `functools.cache` singleton that `turn_tools.py:216` calls directly. Fix: load the book at the edge and inject an `OpeningBook`.
- **GEN-9 (SHOULD).** Frozen dataclasses hold mutable lists (`harness_diff.py:342,360-361`). Fix: use tuples.
- **GEN-11 (SHOULD).** Long files and functions with no stated reason:
  - Files: `chess_rules.py` (409 lines), `turn_tools.py` (330), `agent_loop.py` (322).
  - Functions: `_parse_uci` (~57 lines), `_parse_san` (~47), `game_runner._play` (~50), `game_evaluation.evaluate` (~41).
  - Fix: split the rejection diagnosis out of the parsers, and extract the Turn-message step from `_play`.

#### PREFER

- `spending_guard.py:282` and `turns.py:123` — **PY-1**. A needlessly quoted return type, and `"InfrastructureEvent"` where `Self` fits.

#### Smells (judgement calls)

- **Primitive Obsession:** colour and result are plain `str` (`turns.py:149`, `game_read_model.py:92,132`, `chess_rules.py:37`).
- **Bag of optionals:** `TurnRecord` (`turns.py:144-165`) is why `game_runner.py:341` needs an `assert`.
- **Data Clumps:**
  - (spend, cap) pairs in `spending.check_spending_caps` and `SpendEstimate`
  - parameter lists: `play_turn` (9 params), `GameWorker.__init__` (11)
- **Shotgun Surgery:** `harness_diff.py` lists the 10 setting names twice and reads them with `getattr`.
- **Feature Envy:** `turn_tools.py` `_material`, `_occurrences` and `_attackers` are pure chess rules and belong in the domain.
- **Duplicated wording (two copies):** the protocol wording appears in both `text_tool_calls.py:114,117` and `turn_tools.py:46,49`. The wording is versioned, so if the copies drift, that matters.

### Backend: adapters and entry points (`main.py`, `config.py`, `observability.py`)

**SEC-1 is not a violation.** The server does no authentication, by design:
- ADR-0013 says there is "no login code in KingsTurn". Built-in Entra sign-in protects the web app.
- ADR-0003 gives the API internal ingress only.

What remains is a risk, recorded here: there is no defence in depth, so access control depends entirely on how the infrastructure is configured.

#### MUST

- `adapters/http/games.py:472` (`start_game`), `evaluations.py:166` (`evaluate_game`) and `harness_versions.py:247` (`new_harness_version`) — **PY-9 (MUST)**
  - Problem: these `async def` handlers call the synchronous SQLAlchemy repositories (`create_engine`, `database.py:35`) on the event loop, and the Game worker shares that loop.
  - Fix: make them plain `def` (FastAPI runs those in a threadpool), or wrap the calls in `anyio.to_thread.run_sync`.
- Error responses — **API-2 (MUST)**, one structural finding
  - Problem: every error is `HTTPException(status, "text")` → `{"detail": "..."}`, while validation errors are `{"detail": [...]}`. There is no stable machine-readable `code`, and no exception handler in `main.py`. Examples: `games.py:443,487,491,494`, `queue.py:91,122,124`, `harness_versions.py:66,237,265-269`, `evaluations.py:161,179,189`.
  - Fix: one RFC 9457 Problem Details handler with a `code` per error.
- `adapters/persistence/database.py:66-68` — **API-3 (MUST)**
  - Problem: string-built SQL, `text(f"TRUNCATE {names} RESTART IDENTITY CASCADE")`, with identifiers quoted but not escaped. It is a test-only helper inside production code.
  - Fix: move it to `tests/conftest.py`, and use `identifier_preparer.quote`.
- `adapters/http/queue.py:10` — **ARCH-1 (MUST)**
  - Problem: `from kingsturn.adapters.http.games import ..., _configuration, _game_repository` imports another module's private helpers.
  - Fix: a public `adapters/http/dependencies.py`.
- `adapters/providers/foundry.py:245` — **PY-7 (MUST)**
  - Problem: `except Exception as error:` after the specific excepts. It re-raises with `from`, so the impact is low.
  - Fix: name the azure-identity exceptions (e.g. `CredentialUnavailableError`).
- `adapters/providers/foundry.py:316-379` — **PY-5 / SEC-6 (MUST)**
  - Problem: the LLM response is checked by hand with `isinstance` on `Any` dicts (`_object`, `_text`, `_count`). The checks are thorough, so the problem is the form, not safety.
  - Fix: a Pydantic `ChatCompletion` model with `model_validate`.
- `adapters/http/harness_versions.py:177-182,208` and `queue.py:31` — **SEC-2 (MUST)**. Fix: add `max_length` bounds everywhere, and `min_length=1` plus stripping on `change_note`.
  - `system_prompt`, `turn_message_template` and `no_tool_call_reminder` have no `max_length`.
  - `change_note` has no constraint at all, although its documentation says "not blank".
  - `agent_ids` is unbounded.
- `observability.py:97`, `repositories.py:98`, `games.py:292,395,406` — **PY-2 (MUST)**
  - Problem: `# type: ignore[code]` with no reason.
  - Fix: add the reason (e.g. the Pydantic `computed_field` limitation), or replace with a validated value.
- Magic numbers — **GEN-8 (MUST)**. Fix: named constants.
  - `foundry.py:185-220`: `response.text[:200]`, five times
  - `stockfish.py:93`: `asyncio.timeout(5)`
  - `check.py:101,114,130`: `4000 if model.reasoning else 300`, `[:80]`, `[:60]`

#### SHOULD

- **API-6 (SHOULD).** List endpoints are not paginated, and the POSTs that queue Games are not idempotent, so a client retry queues duplicate Games and spends money.
  - Unpaginated: `GET /experiments` (`games.py:455`), `GET /harness-versions` (`harness_versions.py:70`), `GET /games/{id}/evaluations` (`evaluations.py:194`).
  - Not idempotent: `POST /games` (`games.py:471`) and `POST /experiments/{id}/game-pairs` (`queue.py:101`).
  - Fix: limit/cursor parameters, and an `Idempotency-Key` header.
- `games.py:472-502` — **PY-12 (SHOULD)**
  - Problem: `start_game` holds the Experiment-membership rule and Agent lookups itself, whereas `queue_pairs` delegates the same kind of rule to `queue_game_pairs`.
  - Fix: move the rules into `queue_single_game` and raise domain exceptions.
- **PY-8 (SHOULD).** Exceptions are mapped to HTTP errors in every route. The 503 "No database is configured." check is copied 6 times, `NoSuchExperiment→404` twice, and "No such Game." three times. Fix: app-level exception handlers. This comes together with the API-2 fix.
- `foundry.py:96` — **PY-14 (SHOULD)**
  - Problem: the `httpx.AsyncClient` is never closed. The lifespan (`main.py:130-136`) closes only the Referee.
  - Fix: add `aclose()` and call it from the lifespan.
- **GEN-11 (SHOULD).** Large modules with no stated reason:
  - `repositories.py` (955 lines): `SqlGameRepository` implements four ports, and `main.py:147-151` aliases it three times.
  - `games.py` (516): mostly response models.
  - `foundry.py` (393).

  Fix: split the repository per port, and move the response models out of `games.py`.
- `engine/stockfish.py:32` — **ARCH-8 (SHOULD)**
  - Problem: reads `os.environ["KINGSTURN_STOCKFISH_PATH"]` itself, which duplicates `Settings.stockfish_path`.
  - Fix: take the path from Settings only.
- `games.py:499` and `queue.py:118` — **GEN-9 (SHOULD)**
  - Problem: call `datetime.now(UTC)` directly, while `harness_versions.py:262` uses the injected `app.state.now`.
  - Fix: use the injected clock everywhere.
- `evaluations.py:181,198` — **API-4 (SHOULD)**
  - Problem: a full `read_game` (every Turn and trace) runs only to check that the Game exists.
  - Fix: an `exists` or status query.
- *Noted (consistency wins)* — **PY-11 (SHOULD)**. Dependencies come from the untyped `request.app.state.*` instead of `Depends`. Fix: typed `Depends` providers, done together with the API-2 and ARCH-1 work.

#### PREFER

- `config.py:28` — **ARCH-8**. `foundry_endpoint: str | None` would be better validated as `HttpUrl`.
- *Noted, not counted:*
  - `stockfish.py:92`: `contextlib.suppress(Exception)` in documented best-effort cleanup (ERR-1). Logging at debug level would be better.
  - `check.py:157-166` and `migrations/__main__.py`: `print` used as CLI output, which PY-13 does not target.

#### Smells (judgement calls)

- **Divergent Change:** `SqlGameRepository` serves the Games, Game queue, Evaluations and spend ports.
- **Duplicated Code (two copies):** `ToolCallReadModel` is built in two places (`repositories.py:553-571` from JSON and `:613-631` from ORM rows), and `_tool_call_json` and `_tool_call_row` mirror each other.
- **Speculative Generality:** the `queue_game` adapter method and `_insert` are used only by tests (see GEN-6 above).

**Verified clean:**
- API-5: every migration's `downgrade` works.
- API-7: every `DateTime` is `timezone=True`.
- API-4: no N+1 queries (`joined` / `selectinload`).
- ERR-5: Foundry has timeouts, bounded retries with jitter and a deadline.
- SEC-5: no `shell=True`, `eval`, `pickle` or `yaml`.
- ERR-3: the DB URL is logged with the password hidden.
- Every `# noqa` carries a reason.

### Frontend (`frontend/src`)

`components/ui/**` is vendored shadcn code and is mentioned only where it matters.

#### MUST

- **ARCH-2 + ARCH-1 + ARCH-6 (MUST)**, one structural finding: `src` is organised by file type.
  - Problem: the code is split across `api/`, `components/`, `pages/` and `lib/`.
    - Harness code is spread over `api/harnessVersions.ts`, `components/harness/*` (which also holds the non-component `draft.ts`) and `pages/HarnessesPage.tsx`.
    - Game-only logic (`replay.ts`, `toolCalls.ts`, `moveClasses.ts`) sits in the shared `lib/`.
    - There are no `index.ts` entry points, so every import reaches into internals.
    - `TurnBudget` lives in `api/experiments.ts` but is used by the harness and game code (`api/harnessVersions.ts:2`, `TurnTrace.tsx:3`).
  - Proposed target layout:

    ```
    src/
      app/                      App.tsx, main.tsx, AppShell, ScreenErrorBoundary, ApiStatus + health api
      features/
        games/                  index.ts · api (games, evaluations) · components/* (from components/game)
                                · GameViewerPage · replay.ts · toolCalls.ts · moveClasses.ts
        harness-versions/       index.ts · api · components/* (from components/harness) · draft.ts
                                · HarnessesPage · TurnBudget type
        queue/                  index.ts · api · QueueStatusLine
        experiments/            index.ts · api · ExperimentsPage
        (models/, spending/, compare/ as those screens land: #29, #33, #32)
      shared/                   api/client.ts · lib/format.ts · lib/utils.ts · components/Page.tsx · ui/*
      test/                     setup, shared fixtures, MSW handlers
    ```
- `api/{evaluations,experiments,games,harnessVersions,health,queue}.ts` — **API-1 (MUST)**
  - Problem: every API type is written by hand ("Only the fields the UI uses are typed"). The Tool-set list `components/harness/draft.ts:7` copies the backend's `STANDARD_TOOL_SETS`; #143 already tracks that copy.
  - Fix: generate the types from FastAPI's OpenAPI schema.
- `api/client.ts:14,21,41` — **TS-7 + ARCH-8 (MUST)**
  - Problem: `(await response.json()) as T`. The callback parameters at `:37,51` add two more unchecked shapes, and a `null` entry in `detail` throws at `:52`. Zod is not installed.
  - Fix: `getJson`, `postJson` and `sendJson` take a schema argument.
- `tsconfig.app.json` — **TS-1 (MUST) [tool], not enforced by CI**
  - Problem: `exactOptionalPropertyTypes` is missing. `tsconfig.node.json` also lacks `noUncheckedIndexedAccess`.
  - Fix: add the flags. This breaks exactly one line, `api/client.ts:12`.
- Type assertions in our own code — **TS-3 (MUST)**
  - `lib/replay.ts:75`: `parsed as { move: unknown }`. It is not needed, because `'move' in parsed` already narrows. Fix: delete the cast.
  - `lib/replay.ts:109`: `.toLowerCase() as PieceSymbol`. Fix: a lookup table.
  - `components/harness/HarnessVersionForm.tsx:129,171`: `e.target.value as HarnessDraft[...]`. Fix: type guards or a Zod enum.
  - `components/game/WinningChancesGraph.tsx:77`: `payload[0]?.payload as Point | undefined`. Fix: look the label up by ply.
- Async states not handled — **R-12 (MUST)**
  - `HarnessesPage.tsx:49`: an empty version list renders an empty `<ul>` with no empty state.
  - `HarnessComparison.tsx:91-96`: nothing shows while the diff loads.
  - `GameViewerPage.tsx:37`: `evaluations.isError` is never shown, so `GameSummary` wrongly says "Not evaluated by the Referee yet".
  - `QueueStatusLine.tsx:50`: a failed stop or resume (`control.isError`) is never shown, which also breaks ERR-1.
- `components/harness/HarnessComparison.tsx:43` — **R-8 (MUST)**
  - Problem: `key={index}` on diff rows, which change whenever the comparison changes.
  - Fix: a key from the row's line or field.
- `components/harness/HarnessVersionList.tsx:31,39` — **R-14 (MUST), checked by hand because jsx-a11y is not installed**
  - Problem: the accessible names ("New version from {name}", "Export {name} as JSON") don't contain the visible text, which fails WCAG 2.5.3 (Label in Name).
  - Fix: keep the visible text and add the name as `sr-only` text.
  - Everything else passes: no clickable divs, every input is labelled, and the keyboard works.
- `components/ui/chart.tsx:92` — **R-15 (MUST), vendored code**
  - Problem: `dangerouslySetInnerHTML` with no comment. Its input is only static `ChartConfig`.
  - Fix: a one-line comment saying why it is safe.
- Formatting — **TOOL-1 (MUST) [tool], not enforced**
  - Problem: there is no Prettier or Biome and no format check in CI, and the drift is visible: `lib/utils.ts` uses double quotes and no semicolons, and several lines run past 110 characters (`HarnessVersionForm.tsx:129`, `HarnessComparison.tsx:44,71`).
  - Fix: add a formatter and a CI step.
- Exports with no consumer — **GEN-6 (MUST)**
  - The exports: `fetchEvaluations`, `fetchExperiments`, `fetchGame`, `fetchHealth`, `fetchQueueStatus`, `EVALUATION_POLLS`, `EVALUATION_POLL_INTERVAL_MS`, `nextVersionName`, and `formatGameCost` (used only by tests).
  - `GAME_POLL_INTERVAL_MS` should be used by the tests instead (see Tests).
  - Fix: remove the `export`, or remove the function.
- `lib/toolCalls.ts:13` — **GEN-8 (MUST)**. A literal `'submit_move'`. Fix: a named constant.

#### SHOULD

- **TS-5 (SHOULD).** Bags of nullable fields where discriminated unions would make impossible states unrepresentable:
  - `api/evaluations.ts:11` `Score` (`centipawns | null`, `mate | null`, "Exactly one is set")
  - `api/games.ts:45` `Turn` (`outcome` with nullable `move_*` and `forfeit_reason`)
  - `Game` (`status` with nullable `result` and `finished_at`)
- `lib/replay.ts:132` — **TS-6 (SHOULD)**. `outcome === 'forfeit' ? 'Forfeit' : 'Aborted'` silently treats `'move'` as Aborted. Fix: a `switch` with a `never` check.
- **TS-10 (SHOULD).** No exported hook or component declares its return type (`useGame`, `useQueueControl`, `useHarnessDiff` and the rest).
- **TS-11 (SHOULD).** Props and API types are mutable (`versions: HarnessVersion[]`, `moves: ReplayedMove[]`, `ghostArrows: SquarePair[]`).
- `GameViewerPage.tsx:29,43,47` — **R-7 (SHOULD)**. Three `useMemo`s with no React Compiler and no measured problem.
- **R-9 / GEN-11 (SHOULD).** `GameViewer` (`GameViewerPage.tsx:28-129`, about 100 lines) mixes selection, choosing an evaluation set and a keyboard effect. Fix: a `useMoveSelection` hook. `HarnessVersionForm` is about 200 lines.
- `HarnessVersionForm.tsx` — **R-11 (SHOULD)**. Validation is hand-rolled with `useState`, and `:195` `Number(e.target.value)` silently turns an empty field into `0`. Fix: React Hook Form plus a Zod schema, or React 19 Actions.
- **GEN-5 (SHOULD), third copy.** `.replaceAll('_', ' ')` appears in `lib/toolCalls.ts:14`, `TurnTrace.tsx:143` and `GameSummary.tsx:117`. Fix: one helper in `format.ts`.

#### PREFER

- `package.json`: move the `shadcn` CLI from `dependencies` to `devDependencies`.
- `GameSummary.tsx:22` and `WinningChancesGraph.tsx:48`: hard-coded element ids. Fix: `useId`, as the other components do.
- `GameViewerPage.tsx:96`: a raw `<select>`. Fix: `NativeSelect`, per the kingsturn-ui conventions.

#### Smells (judgement calls)

- **Primitive Obsession:** `HarnessDraft.tool_set: string`, and `'white' | 'black'` is repeated in 4 types (a `Side` type is missing).
- **Speculative Generality:** `GameBoard.tsx:90` guards with `typeof window === 'undefined'` in a client-only SPA.
- **Duplicated Code (two copies):** the setting-label maps in `HarnessComparison.tsx:7` and `HarnessVersionForm.tsx:15`.
- **Inconsistency:** `api/harnessVersions.ts:74,100` neither encode the ids nor use `API_BASE_URL`, unlike `games.ts` and `evaluations.ts`.
- **Middle Man:** `lib/utils.ts` only re-exports `cn`. This is the shadcn convention and is acceptable.

**Checked by hand and clean:**
- TS-13 (no floating promises). This is not enforced by CI: it needs type-aware linting.
- R-3, R-4, R-5: the only `useEffect` is a keydown subscription.
- SEC-3, SEC-4: only `VITE_API_BASE_URL` reaches the client, with no storage or tokens.
- R-16: the Game viewer is lazy-loaded.
- R-1: the one class component is the allowed error boundary.
- Also clean: R-2 (no eslint-disable comments), R-10, GEN-7, GEN-12, TS-9, TS-12.

### Tests (`backend/tests`, frontend `*.test.ts(x)`, `src/test/**`)

Overall the suite is strong:
- contract tests run against both the in-memory and the Postgres adapters
- fakes at the seams (`FakeModelClient`, `FakeReferee`, `FakeClock`, `httpx.MockTransport`)
- a real Postgres in CI, and no `mock.patch` anywhere
- behavioural test names and typed frontend factories

#### MUST

- `backend/tests/test_game_queue_api.py:185` and `test_spending_caps_api.py:60` — **TEST-5 (MUST)**
  - Problem: both prove a negative by waiting on the wall clock: `time.sleep(0.2)  # many worker polls: none of them may claim a Game`. On a slow runner no poll may happen at all, so the test passes when it should not.
  - Fix: wait on a poll counter or event exposed by the worker.
- `frontend/src/pages/GameViewerPage.test.tsx:564` — **TEST-5 (MUST)**
  - Problem: a real timer: `setTimeout(resolve, 50) // let the 502 settle`.
  - Fix: `vi.waitFor` on an observable state.
- `backend/tests/test_game_worker.py:64` — **TEST-5 (MUST, low risk)**
  - Problem: `now = Ticks()` is a module-level mutable clock shared by every test in the file, so timestamps depend on test order.
  - Fix: a function-scoped fixture.
- `GameViewerPage.test.tsx:189,215` and `HarnessesPage.test.tsx:45,216` — **TS-3 (MUST)**
  - Problem: casts such as `as HTMLElement` and `tool_calls[0] as ToolCall`.
  - Fix: an `nth(list, i)` helper that throws when the item is missing.
- `GameViewerPage.test.tsx:475,486,562,569` — **GEN-8 (MUST)**
  - Problem: `poll(2500)` is hard-coded although `GAME_POLL_INTERVAL_MS` exists (`api/games.ts:111`).
  - Fix: import the constant.
- `backend/tests/test_games_api.py:449-480` `add_test_experiment` — **TEST-2 (MUST, borderline)**
  - Problem: it builds ORM rows column by column, so renaming a column breaks the test with no behaviour change.
  - Fix: create the Harness version through `POST /api/harness-versions`.
- **TEST-1 (MUST)**, a coverage gap
  - Problem: `test_dependency_rule.py` enforces only the http→persistence rule. CLAUDE.md rule 4 (the domain imports nothing from the application, the adapters or any SDK) holds today but is untested.
  - Fix: extend the test.
  - Other gaps are acceptable: `providers/check.py` is a documented manual, paid script, and the frontend `api/*.ts` modules are covered through the page tests.
- `backend/pyproject.toml` `[tool.mypy] packages = ["kingsturn"]` — **TOOL-1 (MUST) [tool], not enforced**
  - Problem: the tests are not type-checked, so their `# type: ignore[...]` comments (e.g. `test_game_worker.py:177,224-225`) do nothing. No coverage floor is set either.
  - Fix: add `tests` to mypy, and set `fail_under`.

#### SHOULD

- **TEST-3 (SHOULD), frontend-wide.** No MSW: each file stubs `fetch` by hand with its own URL table (`App.test.tsx:8`, `QueueStatusLine.test.tsx:41`, `GameViewerPage.test.tsx:30,443`, `HarnessesPage.test.tsx:17`). DOM reach-ins remain at `GameViewerPage.test.tsx:273,345`. Fix: MSW with shared default handlers.
- **GEN-5 (SHOULD), third copy or more.**
  - The `now()` helper (3 copies).
  - `FOOLS_MATE` (3).
  - The app-client builder (4).
  - Frontend: the idle-queue and healthy-API fixtures, and the `QueryClient` render helper (3–4).
  - Test modules import helpers from other test modules (`test_game_queue_api.py:26`).
  - Fix: support modules, next to `fakes.py` and under `src/test/`.
- **TEST-7 (SHOULD).**
  - `test_game_repository_contract.py:772-900` has five inline `ToolCallRecord` literals and a 9-field tuple expectation. Fix: a builder.
  - `idleQueue` is an untyped literal in 3 files. Fix: one typed fixture.
- **TEST-6 (SHOULD).** Some tests check several behaviours. Fix: split them.
  - `test_an_unknown_game_has_no_evaluations` (GET and POST)
  - `GameViewerPage.test.tsx:464` (re-fetches, follows, and stops)
  - `test_standalone_mcp_server.py:14` (lists and calls)

#### PREFER / noted

- Hypothesis is random locally and derandomized only in CI (`conftest.py:21`). This is deliberate and documented; printing the seed on failure would help.
- The real-Stockfish tests are deterministic per ADR-0023.
- The raw-SQL `UPDATE`s that simulate old rows are commented and justified.

#### Smells (judgement calls)

- **Large test files:** `test_game_repository_contract.py` (1246 lines), `test_game_worker.py` (1142), `GameViewerPage.test.tsx` (584).
- **Mysterious construction:** `test_game_pairs.py:54` `SEATS.white.__class__(...)`. Fix: import `Agent`.
- **Middle Man:** `QueuedRightAfterTheCheck.__getattr__` forwards everything, which is why it needs `# type: ignore`.

### Repository-wide

- Commit `a0842af` on `main` — **TOOL-3 (SHOULD)**. The message is `.`, which is not a Conventional Commit. It cannot be fixed without rewriting history; the note is so it doesn't happen again.

---

## Architecture conformance

This is the Spec axis, kept separate from Standards. The code was checked against `CONTEXT.md`, ADRs 0001–0027 and `docs/architecture/README.md`.

### Divergences and partials

- **ADR-0015, Partial (MUST).**
  - ADR line: "Async code is written against **anyio**, not asyncio directly."
  - Code:
    - `application/game_worker.py:18,54` uses `asyncio.sleep` as its default sleep
    - `game_worker.py:147` uses `asyncio.to_thread`
    - `main.py:127` (`asyncio.create_task`) and `adapters/engine/stockfish.py:10` (python-chess's engine API is asyncio-based) also use asyncio
  - Fix: switch the worker to `anyio.sleep` and `anyio.to_thread.run_sync`. Then amend ADR-0015 to allow asyncio at the hosting edge (the lifespan task) and in the python-chess engine adapter.

### Terminology (ARCH-7)

- **"Score" used for Evaluation (SHOULD).**
  - Glossary: Evaluation, *Avoid:* "score" (ambiguous).
  - Code, at every layer:
    - the domain's `class Score`, "An Evaluation of a position…" (`domain/move_quality.py:41`)
    - the API's `ScoreResponse`, `best_score`, `second_score` and `score_after` (`adapters/http/evaluations.py:42,66-69`)
    - the frontend's `interface Score` (`frontend/src/api/evaluations.ts:11,22-25`)
  - Fix: rename to `Evaluation`. The JSON is public, so add the new names first and remove the old ones later.
- **"Toolbox" (SHOULD).**
  - Glossary: Tool set, *Avoid:* "toolbox".
  - Code: `class Toolbox(Protocol)` "The Tools of one Turn" (`application/ports/tools.py:24`, 13 sites).
  - Fix: rename to `TurnTools` (the phrase `turn_tools.py` already uses), or add a glossary entry that separates the two.
- **Tool call validity `skipped` has no glossary entry (PREFER).** `ToolCallValidity.SKIPPED` ("requested after the Turn had already ended", `domain/turns.py:41`, `agent_loop.py:229-233`) is stored and served as `validity`. Fix: add a glossary line under Tool call outcome.

### Stale documentation (the code is right)

- **CONTEXT.md "Tool call outcome" (SHOULD).**
  - Glossary line: "Four variants: a **valid** call … an **Illegal move attempt** … a **Malformed tool call** … an **accepted move**".
  - Code: five variants, including `NoteWritten` (`application/tool_call_outcome.py:54,62-63`).
  - Fix: add **Note written** to the glossary.
- **`docs/architecture/README.md` (SHOULD).**
  - Line 14 says "every **Run** is fully traceable", but ADR-0006 says "The earlier glossary term **Run** is dropped".
  - The module map (around lines 70–90) still says the domain holds "Agent, Harness, metrics (TBD)". It omits:
    - domain: `harness.py`, `harness_diff.py`, `move_quality.py`, `spending.py`, `opening_book.py`, `opening_suite.py`, `referee.py`
    - application: `harness_versions.py`, `game_queue.py`, `spending_guard.py`, `game_evaluation.py`
    - adapters: `adapters/engine/`
    - http routers: `queue`, `evaluations`, `harness_versions`
  - Fix: refresh the map.
- **ADR-0019 and ADR-0021 lack pointers to the ADRs that amended them (PREFER).**
  - ADR-0019 says the claim runs "`ORDER BY started_at, id`". The code orders by `started_at, queue_number` (`repositories.py:293`), as ADR-0026 decided.
  - ADR-0021's last consequence was superseded by ADR-0022.
  - Fix: add "Amended by ADR-00xx" lines.

### Checked and conforming

| ADR | What the code does |
| --- | --- |
| 0006 | There is no update path for Harness versions: GET, POST and preview only. |
| 0008 | A fresh `[SystemMessage, Turn message]` list is built every Turn (`agent_loop.py:142-146`). |
| 0009 | There are no engine imports in the Tools or the MCP adapter. |
| 0010 / 0016 | Forfeits and the abort paths are present. |
| 0012 | The agent loop is in the application layer, behind the in-process MCP server. |
| 0017 | `NUL_SYMBOL = "␀"` is applied to every text-carrying row. |
| 0018 | Migrations 0003–0013 only expand the schema. |
| 0019 | The claim uses `FOR UPDATE SKIP LOCKED`, and the worker depends only on ports. |
| 0020 | `notation_mismatch` is a nullable column. |
| 0021 | Games are read only through `read_game`. |
| 0022 | The HTTP layer imports no persistence (enforced by a test). The frontend types are hand-written, which the ADR does not forbid but API-1 does. |
| 0023 | Stockfish 15.1 comes from apt with fixed nodes and `ucinewgame`. |
| 0024 | One snapshot row per Game, deleted in the same transaction. |
| 0025 | The opening book is in the domain. |
| 0026 | `queue_number` is an identity column, with the control flag and the Seed allow-list. |
| 0027 | The guard runs before each claim. |
| CLAUDE.md rule 4 | The dependency rule holds. |
| UI copy | No avoided glossary words appear. |

---

## Skipped rules

| Rule | Skipped? | Reason |
| --- | --- | --- |
| PY-2 (type hints, mypy strict) | Skipped for `src` only | CI runs `uv run mypy` with `strict = true` over `kingsturn`. **Not** skipped for tests, which mypy doesn't check (see TOOL-1 under Tests). `# type: ignore` reasons were still reviewed, since the rule asks for them and the tool doesn't enforce it. |
| PY-3 (ruff check / format) | Skipped | CI runs `ruff check` and `ruff format --check` over the backend and `scripts/`. `# noqa` reasons were still reviewed: all have one. |
| PY-6 (mutable defaults) | Skipped | Ruff rule set `B` (B006) is selected in CI. |
| TS-2 (no `any`) | Skipped | `typescript-eslint` `strict` includes `no-explicit-any`, and CI runs `npm run lint`. |
| TS-4 (`@ts-ignore`) | Skipped | `typescript-eslint` `strict` includes `ban-ts-comment`. |
| R-2 (Rules of Hooks) | Skipped | `eslint-plugin-react-hooks` recommended runs in CI. Checked that there are no `eslint-disable` comments. |
| TS-1 (tsconfig flags) | **Not skipped** | CI runs `tsc`, but the config lacks `exactOptionalPropertyTypes`, so CI doesn't enforce the rule as written. Reported as a finding. |
| TS-13 (floating promises) | **Not skipped** | `no-floating-promises` needs type-aware linting (`strictTypeChecked`), which isn't configured. Checked by hand: clean. |
| R-14 (a11y) | **Not skipped** | `eslint-plugin-jsx-a11y` is not installed. Checked by hand: one finding. |
| TOOL-1 (format) | **Not skipped** | There is no Prettier or Biome and no format step for the frontend. Reported. |
| R-13 (Server Components / Actions) | Not applicable | Vite SPA, with no Server Components or Server Actions. |
| SEC-1 (server-side auth) | Not applicable by decision | ADR-0013 and ADR-0003: built-in Entra sign-in in front, internal API ingress, "no login code in KingsTurn". The remaining risk is recorded under the adapters. |
| SEC-4 (token storage) | Not applicable | The frontend handles no tokens. Auth is a platform cookie (ADR-0013). Checked: no `localStorage` use. |

Data files (`domain/opening_book_data/*.tsv`) and generated shadcn primitives (`components/ui/**`) were reviewed only where they matter.

---

## Summary

The "noted" column counts breaches where consistency with the file wins: they are recorded but not counted as violations. Smells are judgement calls and are counted apart.

### Standards findings by rule and severity

| Rule | MUST | SHOULD | PREFER | Noted |
| --- | ---: | ---: | ---: | ---: |
| ARCH-1 | 1 | | | 1 |
| ARCH-2 (incl. ARCH-1/6 for frontend) | 1 | | | |
| ARCH-8 | | 1 | 1 | |
| GEN-5 | | 5 | | |
| GEN-6 | 2 | | | |
| GEN-8 | 4 | | | |
| GEN-9 | | 3 | | |
| GEN-11 (incl. R-9) | | 3 | | |
| PY-1 | | | 1 | |
| PY-2 | 1 | | | |
| PY-4 | 1 | | | |
| PY-5 (incl. SEC-6) | 1 | | | 1 |
| PY-7 | 2 | | | |
| PY-8 | | 1 | | |
| PY-9 | 1 | | | |
| PY-11 | | | | 1 |
| PY-12 | | 1 | | |
| PY-14 | | 1 | | |
| API-1 | 1 | | | |
| API-2 | 1 | | | |
| API-3 | 1 | | | |
| API-4 | | 1 | | |
| API-6 | | 1 | | |
| SEC-2 | 1 | | | |
| TS-1 | 1 | | | |
| TS-3 | 2 | | | |
| TS-5 | | 1 | | |
| TS-6 | | 1 | | |
| TS-7 | 1 | | | |
| TS-10 | | 1 | | |
| TS-11 | | 1 | | |
| R-7 | | 1 | | |
| R-8 | 1 | | | |
| R-11 | | 1 | | |
| R-12 | 1 | | | |
| R-14 | 1 | | | |
| R-15 | 1 | | | |
| TEST-1 | 1 | | | |
| TEST-2 | 1 | | | |
| TEST-3 | | 1 | | |
| TEST-5 | 3 | | | |
| TEST-6 | | 1 | | |
| TEST-7 | | 2 | | |
| TOOL-1 | 2 | | | |
| TOOL-3 | | 1 | | |
| Unnumbered frontend PREFER items | | | 3 | |
| **Total** | **33** | **28** | **5** | **3** |

Smells (judgement calls): backend domain and application 6, adapters 3, frontend 5, tests 3. Total **17**.

### Architecture conformance

| Kind | MUST | SHOULD | PREFER |
| --- | ---: | ---: | ---: |
| ADR divergence / partial (ADR-0015) | 1 | | |
| Terminology (ARCH-7) | | 2 | 1 |
| Stale doc (CONTEXT.md, architecture README, ADR pointers) | | 2 | 1 |
| **Total** | **1** | **4** | **2** |

### Worst finding per axis

- **Standards:** the Observe and Calculate Tools disagree with the Game on draws by threefold repetition and the fifty-move rule (GEN-5 with a behaviour bug, `turn_tools.py:278` against `chess_rules.py:383`).
- **Standards, highest MUST:** the async route handlers block the event loop shared with the Game worker (PY-9).
- **Architecture conformance:** the Game worker uses asyncio where ADR-0015 requires anyio.
