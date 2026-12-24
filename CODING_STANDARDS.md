# Coding Standards

These standards apply to all hand-written code in this repo, tests and scripts included. Write to them from the first line. Reviewers (human or agent) check the diff against them and cite rules by ID (e.g. `TS-3`).

The aim is code that a person or an agent can find by searching, understand from one file, and change without breaking something elsewhere.

**Severity**

- **MUST**: a violation blocks merge.
- **SHOULD**: fix it, or explain in the PR why not.

**[tool]** marks a rule that ESLint, knip, `tsc`, Ruff, mypy or a test enforces in CI. Reviewers skip it, and check by hand only what the tool can't see, which the rule then says. `scripts/` and `analysis/` have a smaller set (`scripts/ruff.toml`, no mypy), so check their type hints, and the rules that file doesn't select, by hand.

**Scope:** review only the changed code and what it directly touches. An older pattern in the file is no excuse for breaking a MUST in new lines; for a SHOULD, consistency with the file wins and the reviewer notes it.

**Exempt:** generated files (change their source), vendored shadcn/ui primitives (`shared/ui/`), and Alembic migrations that exist.

**Stack:** React 19 + TypeScript in a Vite single-page app, no server rendering (frontend); Python 3.13 with FastAPI (backend).

**Relation to the code-review smell baseline:** this file overrides the baseline where they overlap: *Duplicated Code* → GEN-5; *Speculative Generality* → GEN-6 (MUST); *Mysterious Name* → GEN-2 (MUST); *Primitive Obsession* → TS-5, PY-5, PY-16. A thin route handler that calls one service (PY-12) is intended and is **not** a *Middle Man*.

---

## 1. General principles (all code)

- **GEN-1 (MUST)** Code reads top to bottom without comments that explain *what* it does. A comment gives the *why*: a constraint, a trade-off, a link to an issue. A reference names its document (`research design §33.15`, `ADR-0009`), not a bare number; a file may say once at its top which document its bare section numbers belong to.
- **GEN-2 (MUST)** Names say what a thing is or does in domain language. No `data`, `info`, `temp`, `handleStuff`, `utils2`. Booleans read as questions: `isLoading`, `has_access`, `canEdit`.
- **GEN-3 (SHOULD)** A function does one thing at one level of abstraction. If it needs "and" to describe it, split it.
- **GEN-4 (SHOULD) [tool]** Return early and guard at the top. No block sits deeper than 3 levels inside its function. By hand: the early returns, and the depth outside TypeScript.
- **GEN-5 (SHOULD)** Duplication: tolerate it twice, extract on the third copy, or on the second when the copies already differ. Don't build an abstraction for one caller. A list or value that has to match another one is derived from it, or a test compares the two.
- **GEN-6 (MUST) [tool]** No speculative code (YAGNI): no unused parameters, exports, flags or config options, and no "future" hooks. What only a test uses counts as unused, except the pure function or constant that the test is about, and a dependency that a test injects (PY-11). By hand: in Python, all but unused arguments; in TypeScript, an unused flag, option or field, and what only a test uses.
- **GEN-7 (MUST) [tool]** No dead code, commented-out code, or leftover debug output (`console.log`, `print`, `debugger`, `breakpoint()`). By hand: code that nothing calls, and commented-out TypeScript.
- **GEN-8 (MUST) [tool]** A number or string whose meaning the line itself doesn't show gets a name. `0`, `1`, an index, a Tailwind class and the example values of a test need none. By hand: strings, numbers that aren't compared, and TypeScript.
- **GEN-9 (SHOULD)** Prefer pure functions and immutable data. Push side effects (I/O, time, randomness, network) to the edges.
- **GEN-10 (MUST)** No secrets, tokens, or credentials in code, tests, fixtures or logs. Use environment variables or a secret manager.
- **GEN-11 (SHOULD)** A source file over ~300 lines (a test file: ~500) or a function over ~40 (a React component with its markup: ~80) is split, or says at its top why it belongs together.
- **GEN-12 (MUST) [tool]** Every `TODO` links to an issue: `// TODO(#123): ...`. By hand: in TypeScript.
- **GEN-13 (SHOULD)** **Names can be found by text search.** One public name means one thing in the whole repo and keeps it: no renaming on import or export except to settle a clash. Don't build an identifier, a route, an error `code` or an attribute name out of pieces (`getattr(x, f"{a}_{b}")`).
- **GEN-14 (SHOULD)** **One way to do each thing.** Before writing a helper or adding a library, look for the one that exists (table below, `shared/`, `ports/`). A better way gets its own issue and then replaces the old one everywhere; the two don't live side by side.

| To do this | Use |
| --- | --- |
| Call the API from the frontend | `getJson` / `postJson` / `sendJson` in a hook of the feature's `api.ts`, with a schema from `@/shared/api/contract.ts` |
| Finish a `switch` over a union | `unreachable()` from `@/shared/lib/unreachable.ts`; in Python `assert_never` |
| Write a date, a sum of money or a number on screen | `@/shared/lib/format.ts` |
| Read the time in the backend | the injected `Clock` (`ports/clock.py`; `ClockDep` in a route) |
| Refuse a request | raise a domain or application exception and map it to a `code` in `adapters/http/problems.py` (ADR-0029) |
| Give a route what it needs | a typed `Annotated` dependency from `adapters/http/dependencies.py` |
| Type a JSON value in the backend | `JsonValue` / `JsonObject` (`ports/json_value.py`) |
| Fake something in a test | `src/test/` (MSW, fixtures) in the frontend; `fakes.py`, `in_memory_games.py`, `trace_records.py` and their neighbours in `backend/tests/` |

## 2. Architecture & module design

- **ARCH-1 (MUST) [tool]** **Deep modules.** A module exposes a small, simple interface that hides a lot of implementation. Callers import from the module's entry point (`index.ts` / `__init__.py`), never from its internals. *In Python the unit is the module* (ADR-0033): callers import a module's public names, never its `_private` ones; a package exists only to split one module that grew too big, and then its `__init__.py` is the entry point (e.g. `adapters/persistence/repositories/`). Packages are not re-export barrels. By hand: an `index.ts` that exports more than others use.
- **ARCH-2 (MUST)** **Things that change together live together.** The frontend is organised by feature (`features/spending/` with its components, hooks, API module, types and tests), never by file type. The backend is organised by layer, with one module per domain concept or use case.
- **ARCH-3 (MUST) [tool]** **Dependencies point inward.** Domain/business logic does not import from UI, HTTP frameworks, ORMs or SDKs. Those depend on the domain, not the other way round. python-chess is the domain's own vocabulary and is allowed (ADR-0002). By hand: in the frontend, a module of pure logic imports no React.
- **ARCH-4 (SHOULD)** **Seams at the edges.** External systems (DB, payment provider, LLM API, email) sit behind an interface (TS `type`/`interface`, Python `Protocol`) so they can be swapped or faked in tests.
- **ARCH-5 (MUST)** No circular imports between modules or features.
- **ARCH-6 (SHOULD)** Shared code is promoted to `shared/` (frontend) or a shared module (backend) only once two features need it.
- **ARCH-7 (SHOULD)** Use the domain's terms consistently across code, DB, API and docs. If the domain glossary (`CONTEXT.md`) calls it an "Order", it isn't a "Purchase" in one file. On screen, plain words may replace a term: the `kingsturn-ui` skill says which.
- **ARCH-8 (MUST)** Validate data at trust boundaries (HTTP requests, external APIs, env vars, file input, LLM output) and trust the typed value inside. No second check for what the type already rules out.

## 3. TypeScript

- **TS-1 (MUST) [tool]** `strict: true`, plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` in `tsconfig`. Don't loosen them.
- **TS-2 (MUST) [tool]** No `any`. Use `unknown` and narrow it. Exception: a typed wrapper around an untyped library, with a comment.
- **TS-3 (MUST) [tool]** No `as` type assertions and no non-null `!`. Narrow with a type guard, validate, or annotate the value; `satisfies` checks a literal without widening it. `as const` is fine. In tests, `nth(list, i)` (`@/shared/lib/nth.ts`) and `instanceof` replace a cast. Where a library's or a JSON import's types leave no honest way, one line is disabled with its reason. By hand: a library's `any` given a type by an annotation, and a type predicate that doesn't check what it claims.
- **TS-4 (MUST) [tool]** No `@ts-ignore`. `@ts-expect-error` only with a comment explaining why.
- **TS-5 (SHOULD)** Model states with **discriminated unions**, not a bag of optional fields. Make impossible states unrepresentable.

  ```ts
  // Bad
  type Request = { loading: boolean; data?: User; error?: string };
  // Good
  type Request =
    | { status: "loading" }
    | { status: "success"; data: User }
    | { status: "error"; error: string };
  ```
- **TS-6 (MUST) [tool]** A `switch` over a union names every member. By hand: a `default` calls `unreachable()`, and a chain of `if`s or ternaries over a union of our own with three or more members becomes a `switch` or a `Record` keyed by the union. Early returns on a TanStack Query result (`isPending`, `isError`) are fine.
- **TS-7 (MUST)** Parse untrusted data with a Zod schema and derive the type from it (`z.infer`); for the API, use the generated schemas (ADR-0030). Don't hand-write a type and hope the JSON matches.
- **TS-8** Retired: `satisfies` is part of TS-3.
- **TS-9 (MUST) [tool]** String-literal unions or `as const` objects, never `enum`.
- **TS-10 (MUST) [tool]** Exported functions have explicit return types. Local ones can rely on inference. By hand: what a test file exports.
- **TS-11 (SHOULD)** Use `readonly` and `ReadonlyArray` for the arrays, maps and sets in props, parameters, shared types and module-level constants.
- **TS-12 (MUST) [tool]** Named exports only, so that a name is the same everywhere it is used. Config files that a tool loads are the exception.
- **TS-13 (MUST) [tool]** Handle every promise: `await` it, return it, or mark it deliberately with `void`. No floating promises.

## 4. React

- **R-1 (MUST)** Function components and hooks only. The one component class is the error boundary.
- **R-2 (MUST) [tool]** Follow the Rules of React. `eslint-plugin-react-hooks` passes with no disables.
- **R-3 (MUST)** **`useEffect` only syncs with something outside React** (a subscription, a DOM API, a timer, a non-React widget). What can be computed from props or state is computed during render, and what happens because of a click happens in its handler.
- **R-4 (MUST) [tool]** No data fetching in `useEffect`. Use TanStack Query. Only `shared/api/client.ts` calls `fetch`. By hand: no `getJson` in an effect either.
- **R-5 (MUST)** **Server state ≠ client state.** Server data lives in TanStack Query, not copied into `useState` or a global store. Context is for real UI-wide client state only.
- **R-6 (SHOULD)** Keep state as low as possible and lift it only when needed. Don't mirror props into state.
- **R-7 (SHOULD)** Add `useMemo` / `useCallback` / `memo` only for a measured problem or a library that needs a stable reference, and say which in a comment (the project does not use React Compiler).
- **R-8 (MUST)** Lists use stable, unique `key`s from the data. Never the array index for lists that can reorder, insert or delete.
- **R-9 (SHOULD)** A component decides what to show. Sorting, grouping, calculating or parsing moves into a plain function, and state with its effects into a custom hook (`useXxx`), so that it can be tested without rendering.
- **R-10 (SHOULD)** Prefer composition (`children`, slots) over prop drilling and over boolean props that toggle layouts (`isCompact`, `isAdmin`, `showHeader`...). Many boolean props means it should be several components.
- **R-11 (SHOULD)** Forms validate with the generated request schema (`zNew…Request.safeParse`, ADR-0030) before sending, and keep a number field's text so that an empty field is an error, never `0`. The server validates again.
- **R-12 (MUST)** Every async UI handles loading, error and empty states. Use Suspense and error boundaries where the framework supports them.
- **R-13** Retired: it covered Server Components and Server Actions, which this app does not have.
- **R-14 (MUST) [tool]** **Accessibility:** semantic HTML first (`button`, not clickable `div`); images have `alt`. `eslint-plugin-jsx-a11y-x` passes (ADR-0032). By hand: every input has a label, and everything interactive works by keyboard, has a visible focus style, and its accessible name contains its visible text.
- **R-15 (MUST) [tool]** No `dangerouslySetInnerHTML` unless the content is sanitized, with a comment that says how.
- **R-16 (MUST) [tool]** The board, the chart library and three.js load on demand only (`lazy()`), never with the first page: CI checks the built page. By hand: don't add a library for one function.

## 5. Python

- **PY-1 (MUST) [tool]** Target Python 3.13. Use modern syntax: `list[str]`, `X | None`, `match` where it reads better, `type` aliases.
- **PY-2 (MUST) [tool]** Full type hints on all functions, methods and class attributes. mypy `--strict` passes; a `# type: ignore` or `# noqa` names its code and its reason.
- **PY-3 (MUST) [tool]** `ruff check` and `ruff format` pass.
- **PY-4 (MUST) [tool]** No `Any` in public signatures. Use `Protocol`, generics, `TypedDict` or a Pydantic model; a library's own type with `Any` in it is fine where we hand it to that library. By hand: `Any` as a field or inside a type (`dict[str, Any]`), and in tests, where a parsed JSON body may be `Any`.
- **PY-5 (MUST)** In an adapter, Pydantic v2 models for data crossing the boundary (API request/response, a Provider's reply, config via `pydantic-settings`). The domain and the application import no Pydantic: what a Model wrote is parsed there into typed values. Plain `@dataclass(frozen=True)` for internal value objects; a mutable dataclass (a record filled in step by step) also sets `slots=True`, so a misspelt field is an error. `slots=True` is optional on frozen ones (ADR-0033).
- **PY-6 (MUST) [tool]** Never use mutable default arguments (`def f(x=[])`).
- **PY-7 (MUST) [tool]** Catch specific exceptions. `except Exception` stands only where one failure must not take down what goes on around it (one Game, Turn, evaluation, request or worker poll, a best-effort save, the cleanup after another failure), and is logged with its traceback, once. A new exception keeps its cause (`raise ... from err`); `from None` only when the cause would tell the reader nothing. By hand: how narrow the caught type is, whether a broad one has such a place, and `from None`.
- **PY-8 (SHOULD)** Define domain exceptions named in domain words (`class NoSuchGame(LookupError)`, no `Error` suffix needed) and map them to HTTP errors in one place, not inside business logic.
- **PY-9 (MUST)** Async correctness: no blocking calls (`requests`, `time.sleep`, sync DB drivers, heavy CPU work) inside `async def`. Use async clients (`httpx.AsyncClient`) or `anyio.to_thread.run_sync`. A route that only calls the synchronous repositories is a plain `def`: FastAPI runs it in a thread. The one exception is the Game worker, whose short repository calls block the event loop it runs in (accepted in ADR-0015: database access stays synchronous for now).
- **PY-10 (SHOULD)** Write async code against anyio (ADR-0015): an anyio task group for concurrent tasks, not a bare `gather` with unhandled failures. Set timeouts on every network call. Never swallow a cancellation.
- **PY-11 (SHOULD)** Use dependency injection (FastAPI `Depends` or constructor arguments), not module-level globals or singletons, for DB sessions, clients and settings.
- **PY-12 (SHOULD)** Route handlers are thin: validate input, call a service function, return the response. Business logic lives in a service/domain layer with no framework imports.
- **PY-13 (MUST) [tool]** Use `logging` (`observability.py` writes it as JSON) with a module logger (`logger = logging.getLogger(__name__)`), never `print`, except in a command that is run by hand. The message is a fixed sentence; what varies goes in `extra={...}` or in a `%s` argument. By hand: a message that is itself a variable.
- **PY-14 (SHOULD) [tool]** Use `pathlib` over `os.path` and f-strings over `%`/`.format`. By hand: a context manager for anything that must be closed.
- **PY-15 (MUST)** Dependencies are pinned through the lock file (`uv.lock`, `package-lock.json`). New dependencies need a reason in the PR.
- **PY-16 (SHOULD) [tool]** The type says what is allowed: a closed set of values is a `StrEnum` or a `Literal`, not `str`; a value with several shapes is a union of frozen dataclasses, not one class with optional fields. A `match` over either names every case or ends in `assert_never`. By hand: the choice of type, and a `case _` that hides a missing case.
- **PY-17 (SHOULD) [tool]** A `bool` parameter is keyword-only, so that the call says what `True` means. By hand: a dataclass field, and a `bool` behind an alias (`chess.Color`).

## 6. API & data

- **API-1 (MUST) [tool]** The API contract is defined once (OpenAPI from FastAPI/Pydantic) and the frontend types are generated from it, not re-typed by hand. By hand: no copy of a response type or of a list the API serves.
- **API-2 (MUST)** Errors use one consistent shape (RFC 9457 Problem Details, ADR-0029) with a stable machine-readable `code`.
- **API-3 (MUST) [tool]** All DB queries are parameterized (ORM or bound params). No string-built SQL. By hand: `text()` with anything but a literal.
- **API-4 (SHOULD)** Watch for N+1 queries; load related data eagerly when you know you need it.
- **API-5 (MUST)** Schema changes ship as a migration (Alembic) that is reversible or documents why it isn't.
- **API-6 (SHOULD)** List endpoints take `limit` and `cursor` (ADR-0031). Mutating endpoints that can be retried are idempotent (idempotency key or natural key).
- **API-7 (MUST) [tool]** Store and transmit times as UTC with timezone (`datetime` aware, ISO 8601). By hand: columns are `DateTime(timezone=True)`, the zone is UTC, and local time appears only in the UI.

## 7. Error handling & observability

- **ERR-1 (MUST)** Never swallow errors silently. Either handle them meaningfully, or let them propagate.
- **ERR-2 (MUST)** Error messages that a user reads, on screen or in an API error's `detail`, are helpful and contain no stack traces, SQL or internal IDs.
- **ERR-3 (MUST)** Logs never contain secrets, tokens, passwords or personal data (emails, phone numbers) unless masked.
- **ERR-4 (SHOULD)** Log with context (request ID, entity IDs) at the right level: `debug` for detail, `info` for business events, `warning` for recoverable problems, `error` for failures that need attention.
- **ERR-5 (SHOULD)** External calls have timeouts and, where safe, retries with backoff.
- **ERR-6 (SHOULD)** An error for a developer (a log line, an exception that means a bug or a wrong setup, a failing script) says what was expected and what came instead, with the value. When there is a known way out (a command, a setting, a file to change), it names it.

## 8. Security

- **SEC-1 (MUST)** Sign-in is Container Apps' built-in Entra sign-in in front of the whole app, and the API has internal ingress (ADR-0003, ADR-0013). A change must not open a path around it; only `/api/health/database` is excluded (ADR-0034).
- **SEC-2 (MUST)** Validate and constrain all input (type, length, range, allowed values).
- **SEC-3 (MUST)** No secrets in the frontend bundle. Only explicitly public env vars (`VITE_*`) reach the client.
- **SEC-4** Retired: it covered tokens in the browser, and KingsTurn has none (SEC-1).
- **SEC-5 (MUST) [tool]** Don't use `eval`, `exec`, `pickle` on untrusted data, `yaml.load` without `SafeLoader`, or `shell=True` with user input.
- **SEC-6 (MUST)** For LLM features: treat model output as untrusted input (parse and check it before use, PY-5); never let prompt content alone authorize an action; keep API keys server-side.

## 9. Testing

- **TEST-1 (MUST)** New behaviour and bug fixes come with tests. A bug fix includes a test that fails without the fix.
- **TEST-2 (MUST)** Test behaviour through the public interface, not implementation details. Tests shouldn't break on a refactor that doesn't change behaviour.
- **TEST-3 (SHOULD)** Frontend: Vitest + React Testing Library. Query by role and label (`getByRole`), as a user would, not by class or test ID unless there is no accessible handle. Mock the network with MSW, not by mocking modules.
- **TEST-4 (SHOULD)** Backend: pytest with fixtures. Prefer fakes at the seams (ARCH-4) over deep `mock.patch` chains. Integration tests hit a real DB (the Compose `db`) for repository code.
- **TEST-5 (MUST)** Tests are deterministic: no real network, no dependence on wall-clock time, random order or shared state. Freeze time and seed randomness.
- **TEST-6 (SHOULD)** One behaviour per test, named as a sentence that says what holds: `test_rejects_expired_coupon`, `it("shows an error when the email is taken")`. The name alone tells what broke.
- **TEST-7 (SHOULD)** Use typed factories/builders for test data instead of large inline literals or `as` casts.
- **TEST-8 (SHOULD)** An expected value is a literal, a worked example or a known game, never recomputed with the logic under test. A constant of the code (a poll interval, a cap) is fine as an input.

## 10. Tooling & commits

- **TOOL-1 (MUST) [tool]** CI is green: lint (ESLint + `typescript-eslint` `strictTypeChecked`, Ruff), format (Prettier, Ruff format), type check (`tsc`, mypy), tests.
- **TOOL-2 (MUST)** Don't disable a lint rule for a whole file. A disable for one line names the rule and gives the reason.
- **TOOL-3 (SHOULD)** Commits follow Conventional Commits (`feat:`, `fix:`, `refactor:`...). A PR does one thing; refactors are separate from behaviour changes.
- **TOOL-4 (SHOULD) [tool]** A Python module starts with a docstring that says what it is for. A public function, class or constant has one when its name and types don't tell a caller everything: units, `None`, side effects, what it raises. Architectural decisions go into ADRs. By hand: all but a module's docstring, and that of a package's `__init__.py`.

---

## Checklist (quick pass)

The author goes through it against their own diff before the review; the reviewer goes through it again. It lists the rules that matter most and the ones broken most often, not all of them.

1. Are trust boundaries validated (ARCH-8, TS-7, PY-5, SEC-6)?
2. Any `as`, `!`, `Any`, broad `except` (TS-3, PY-4, PY-7)?
3. Any effect used for derived state or for a click (R-3)? Server state copied into client state (R-5)?
4. A new path around the sign-in (SEC-1)? Secrets anywhere they shouldn't be (GEN-10, SEC-3)?
5. Tests cover the new behaviour through the public interface (TEST-1, TEST-2)? Any that depend on the clock, the network or their order (TEST-5)?
6. Anything unused: a parameter, field, export or option (GEN-6)?
7. A number or string that means something but has no name (GEN-8)?
8. A second way to do what the table in section 1 already does (GEN-14)? The same code for the third time (GEN-5)?
9. Would a text search for the domain word find this code (GEN-2, GEN-13, ARCH-7)?
10. Does each new error say what was wrong, in words for its reader (ERR-2, ERR-6)?
