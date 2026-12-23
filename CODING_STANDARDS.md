# Coding Standards

These standards apply to every change in this repo. Write code to them from the first line. Reviewers (human or agent) check the diff against them and cite rules by ID (e.g. `TS-3`).

**Severity**

- **MUST** — a violation blocks merge.
- **SHOULD** — fix it, or explain in the PR why not.
- **PREFER** — a judgement call; raise it as a suggestion.

**Scope:** review only the changed code and what it directly touches. Don't flag old code the diff didn't change. If a rule conflicts with an existing pattern in the file, consistency with the file wins and the reviewer notes it.

**Stack:** React 19 + TypeScript in a Vite single-page app, no server rendering (frontend); Python 3.13 with FastAPI (backend).

**Tooling-enforced rules:** rules tagged **[tool]** are enforced by ESLint, Ruff, `tsc` or the type checker in CI. Reviewers skip them when CI runs that check, and review them by hand only when it doesn't.

**Relation to the code-review smell baseline:** this file overrides the baseline smells where they overlap:

- *Duplicated Code* → follow GEN-5. Flag duplication only on the third copy, or when two copies are already drifting apart.
- *Speculative Generality* → GEN-6 makes this a hard violation here (MUST), not just a judgement call.
- *Mysterious Name* → GEN-2 (MUST).
- *Primitive Obsession* → see TS-5 and PY-5. Domain concepts that cross a boundary get their own type or schema.
- *Middle Man* → a thin route handler that calls one service (PY-12) is intended and is **not** a Middle Man.

---

## 1. General principles (all code)

- **GEN-1 (MUST)** Code reads top to bottom without needing comments to explain *what* it does. Comments explain *why* (a constraint, a trade-off, a link to an issue).
- **GEN-2 (MUST)** Names say what a thing is or does in domain language. No `data`, `info`, `temp`, `handleStuff`, `utils2`. Booleans read as questions: `isLoading`, `has_access`, `canEdit`.
- **GEN-3 (SHOULD)** A function does one thing at one level of abstraction. If it needs "and" to describe it, split it.
- **GEN-4 (SHOULD)** Return early and guard at the top. Nesting deeper than 3 levels is a smell.
- **GEN-5 (SHOULD)** Duplication: tolerate it twice, extract on the third time (rule of three). Don't build an abstraction for one caller.
- **GEN-6 (MUST)** No speculative code (YAGNI): no unused parameters, flags, config options or "future" hooks.
- **GEN-7 (MUST)** No dead code, commented-out code, or leftover debug output (`console.log`, `print`, `debugger`, `breakpoint()`).
- **GEN-8 (MUST)** No magic numbers or strings when the value has meaning. Name it as a constant or enum.
- **GEN-9 (SHOULD)** Prefer pure functions and immutable data. Push side effects (I/O, time, randomness, network) to the edges.
- **GEN-10 (MUST)** No secrets, tokens, or credentials in code, tests, fixtures or logs. Use environment variables or a secret manager.
- **GEN-11 (SHOULD)** A file over ~300 lines or a function over ~40 lines needs a reason.
- **GEN-12 (MUST)** Every `TODO` links to an issue: `// TODO(#123): ...`.

## 2. Architecture & module design

- **ARCH-1 (MUST)** **Deep modules.** A module exposes a small, simple interface that hides a lot of implementation. Callers import from the module's entry point (`index.ts` / `__init__.py`), never from its internals. *In Python the unit is the module* (ADR-0033): callers import a module's public names, never its `_private` ones (a test guards this); a package exists only to split one module that grew too big, and then its `__init__.py` is the entry point (e.g. `adapters/persistence/repositories/`). Packages are not re-export barrels.
- **ARCH-2 (MUST)** **Organise by feature, not by file type.** Code for one feature lives together (`features/billing/` with its components, hooks, api, types, tests), not split across `components/`, `hooks/`, `services/`.
- **ARCH-3 (MUST)** **Dependencies point inward.** Domain/business logic does not import from UI, HTTP frameworks, ORMs or SDKs. Those depend on the domain, not the other way round.
- **ARCH-4 (SHOULD)** **Seams at the edges.** External systems (DB, payment provider, LLM API, email) sit behind an interface (TS `type`/`interface`, Python `Protocol`) so they can be swapped or faked in tests.
- **ARCH-5 (MUST)** No circular imports between modules or features.
- **ARCH-6 (SHOULD)** Features don't reach into each other's internals. Shared code is promoted to `shared/` (frontend) or a shared package (backend) only once two features need it.
- **ARCH-7 (SHOULD)** Use the domain's terms consistently across code, DB, API and docs. If the domain glossary (`CONTEXT.md`) calls it an "Order", it isn't a "Purchase" in one file. On screen, plain words may replace a term: the `kingsturn-ui` skill says which.
- **ARCH-8 (MUST)** Validate data at trust boundaries (HTTP requests, external APIs, env vars, file input, LLM output) and trust the typed value inside.

## 3. TypeScript

- **TS-1 (MUST) [tool]** `strict: true`, plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` in `tsconfig`. Don't loosen them.
- **TS-2 (MUST) [tool]** No `any`. Use `unknown` and narrow it. Exception: a typed wrapper around an untyped library, with a comment.
- **TS-3 (MUST)** No `as` type assertions to silence the compiler, and no non-null `!`. Narrow with type guards, or validate. `as const` and `satisfies` are fine.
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
- **TS-6 (SHOULD)** Handle unions exhaustively: `switch` with a `never` check in the `default` branch.
- **TS-7 (MUST)** Parse untrusted data with a Zod schema and derive the type from it (`z.infer`); for the API, use the generated schemas (ADR-0030). Don't hand-write a type and hope the JSON matches.
- **TS-8 (SHOULD)** Use `satisfies` to check object literals against a type without widening them.
- **TS-9 (PREFER)** Use string-literal unions or `as const` objects instead of `enum`.
- **TS-10 (SHOULD)** Exported functions have explicit return types. Local ones can rely on inference.
- **TS-11 (SHOULD)** Use `readonly` and `ReadonlyArray` for data that shouldn't change.
- **TS-12 (PREFER)** Use named exports over default exports, so renames and imports stay consistent.
- **TS-13 (MUST) [tool]** Handle every promise: `await` it, return it, or mark it deliberately with `void`. No floating promises.

## 4. React

- **R-1 (MUST)** Function components and hooks only. No class components (except error boundaries if a library isn't used).
- **R-2 (MUST) [tool]** Follow the Rules of Hooks. `eslint-plugin-react-hooks` passes with no disables.
- **R-3 (MUST)** **Don't use effects to derive state.** If a value can be computed from props or state, compute it during render. `useEffect` is for syncing with external systems only (subscriptions, DOM APIs, non-React widgets).
- **R-4 (MUST)** No data fetching in `useEffect`. Use TanStack Query.
- **R-5 (MUST)** **Server state ≠ client state.** Server data lives in TanStack Query, not copied into `useState` or a global store. Context is for real UI-wide client state only.
- **R-6 (SHOULD)** Keep state as low as possible and lift it only when needed. Don't mirror props into state.
- **R-7 (SHOULD)** Add `useMemo` / `useCallback` / `memo` only for a measured problem, not by default (the project does not use React Compiler).
- **R-8 (MUST)** Lists use stable, unique `key`s from the data. Never the array index for lists that can reorder, insert or delete.
- **R-9 (SHOULD)** Components stay small and focused. Move non-trivial logic into a custom hook (`useXxx`) or a plain function that can be tested without rendering.
- **R-10 (SHOULD)** Prefer composition (`children`, slots) over prop drilling and over boolean props that toggle layouts (`isCompact`, `isAdmin`, `showHeader`...). Many boolean props means it should be several components.
- **R-11 (SHOULD)** Forms validate with the generated request schema (`zNew…Request.safeParse`, ADR-0030) before sending, and keep a number field's text so that an empty field is an error, never `0`. The server validates again.
- **R-12 (MUST)** Every async UI handles loading, error and empty states. Use Suspense and error boundaries where the framework supports them.
- **R-13** Retired: it covered Server Components and Server Actions, which this app does not have.
- **R-14 (MUST)** **Accessibility:** semantic HTML first (`button`, not clickable `div`); every input has a label; images have `alt`; interactive elements work by keyboard and have a visible focus style. `eslint-plugin-jsx-a11y` passes (in this repo its eslint-community fork, `eslint-plugin-jsx-a11y-x`, which supports ESLint 10).
- **R-15 (MUST)** No `dangerouslySetInnerHTML` unless the content is sanitized, with a comment that says how.
- **R-16 (SHOULD)** Lazy-load heavy, below-the-fold or route-level code. Don't import a whole library for one function.

## 5. Python

- **PY-1 (MUST)** Target Python 3.13. Use modern syntax: `list[str]`, `X | None`, `match` where it reads better, `type` aliases.
- **PY-2 (MUST) [tool]** Full type hints on all functions, methods and class attributes. mypy `--strict` passes with no new `# type: ignore` unless it has a specific code and a reason.
- **PY-3 (MUST) [tool]** `ruff check` and `ruff format` pass. Don't disable rules inline without a reason.
- **PY-4 (MUST)** No `Any` in public signatures. Use `Protocol`, generics, `TypedDict` or a Pydantic model.
- **PY-5 (MUST)** Pydantic v2 models for data crossing boundaries (API request/response, external APIs, config via `pydantic-settings`, LLM output). Plain `@dataclass(frozen=True)` for internal value objects; a mutable dataclass (a record filled in step by step) also sets `slots=True`, so a misspelt field is an error. `slots=True` is optional on frozen ones (ADR-0033).
- **PY-6 (MUST) [tool]** Never use mutable default arguments (`def f(x=[])`).
- **PY-7 (MUST)** Catch specific exceptions. No bare `except:` and no `except Exception: pass`. If you catch and re-raise, use `raise ... from err`.
- **PY-8 (SHOULD)** Define domain exceptions (`class OrderNotFound(DomainError)`) and map them to HTTP errors in one place, not inside business logic.
- **PY-9 (MUST)** Async correctness: no blocking calls (`requests`, `time.sleep`, sync DB drivers, heavy CPU work) inside `async def`. Use async clients (`httpx.AsyncClient`) or `anyio.to_thread.run_sync`.
- **PY-10 (SHOULD)** Write async code against anyio (ADR-0015): an anyio task group for concurrent tasks, not a bare `gather` with unhandled failures. Set timeouts on every network call.
- **PY-11 (SHOULD)** Use dependency injection (FastAPI `Depends` or constructor arguments), not module-level globals or singletons, for DB sessions, clients and settings.
- **PY-12 (SHOULD)** Route handlers are thin: validate input, call a service function, return the response. Business logic lives in a service/domain layer with no framework imports.
- **PY-13 (MUST)** Use `logging` (`observability.py` writes it as JSON) with a module logger (`logger = logging.getLogger(__name__)`), never `print`.
- **PY-14 (SHOULD)** Use `pathlib` over `os.path`, f-strings over `%`/`.format`, context managers for anything that must be closed.
- **PY-15 (MUST)** Dependencies are pinned through the lock file (`uv.lock`, `package-lock.json`). New dependencies need a reason in the PR.

## 6. API & data

- **API-1 (MUST)** The API contract is defined once (OpenAPI from FastAPI/Pydantic) and the frontend types are generated from it, not re-typed by hand.
- **API-2 (MUST)** Errors use one consistent shape (e.g. RFC 9457 Problem Details) with a stable machine-readable `code`.
- **API-3 (MUST)** All DB queries are parameterized (ORM or bound params). No string-built SQL.
- **API-4 (SHOULD)** Watch for N+1 queries; load related data eagerly when you know you need it.
- **API-5 (MUST)** Schema changes ship as a migration (Alembic) that is reversible or documents why it isn't.
- **API-6 (SHOULD)** List endpoints are paginated. Mutating endpoints that can be retried are idempotent (idempotency key or natural key).
- **API-7 (MUST)** Store and transmit times as UTC with timezone (`datetime` aware, ISO 8601). Convert to local time only in the UI.

## 7. Error handling & observability

- **ERR-1 (MUST)** Never swallow errors silently. Either handle them meaningfully, or let them propagate.
- **ERR-2 (MUST)** User-facing error messages are helpful and contain no stack traces, SQL or internal IDs.
- **ERR-3 (MUST)** Logs never contain secrets, tokens, passwords or personal data (emails, phone numbers) unless masked.
- **ERR-4 (SHOULD)** Log with context (request ID, user ID, entity IDs) at the right level: `debug` for detail, `info` for business events, `warning` for recoverable problems, `error` for failures that need attention.
- **ERR-5 (SHOULD)** External calls have timeouts and, where safe, retries with backoff.

## 8. Security

- **SEC-1 (MUST)** Sign-in is Container Apps' built-in Entra sign-in in front of the whole app, and the API has internal ingress (ADR-0003, ADR-0013). A change must not open a path around it; only `/api/health/database` is excluded (ADR-0034).
- **SEC-2 (MUST)** Validate and constrain all input (type, length, range, allowed values).
- **SEC-3 (MUST)** No secrets in the frontend bundle. Only explicitly public env vars (`VITE_*`) reach the client.
- **SEC-4 (MUST)** Tokens live in `HttpOnly`, `Secure`, `SameSite` cookies, not `localStorage`.
- **SEC-5 (MUST)** Don't use `eval`, `exec`, `pickle` on untrusted data, `yaml.load` without `SafeLoader`, or `shell=True` with user input.
- **SEC-6 (MUST)** For LLM features: treat model output as untrusted input (validate with a schema before use); never let prompt content alone authorize an action; keep API keys server-side.

## 9. Testing

- **TEST-1 (MUST)** New behaviour and bug fixes come with tests. A bug fix includes a test that fails without the fix.
- **TEST-2 (MUST)** Test behaviour through the public interface, not implementation details. Tests shouldn't break on a refactor that doesn't change behaviour.
- **TEST-3 (SHOULD)** Frontend: Vitest + React Testing Library. Query by role and label (`getByRole`), as a user would, not by class or test ID unless there is no accessible handle. Mock the network with MSW, not by mocking modules.
- **TEST-4 (SHOULD)** Backend: pytest with fixtures. Prefer fakes at the seams (ARCH-4) over deep `mock.patch` chains. Integration tests hit a real DB (the Compose `db`) for repository code.
- **TEST-5 (MUST)** Tests are deterministic: no real network, no dependence on wall-clock time, random order or shared state. Freeze time and seed randomness.
- **TEST-6 (SHOULD)** One behaviour per test, named for what it checks: `test_rejects_expired_coupon`, `it("shows an error when the email is taken")`.
- **TEST-7 (SHOULD)** Use typed factories/builders for test data instead of large inline literals or `as` casts.

## 10. Tooling & commits

- **TOOL-1 (MUST) [tool]** CI is green: lint (ESLint + `typescript-eslint` `strictTypeChecked`, Ruff), format (Prettier, Ruff format), type check (`tsc`, mypy), tests.
- **TOOL-2 (MUST)** Don't disable a lint rule for a whole file to get a diff through.
- **TOOL-3 (SHOULD)** Commits follow Conventional Commits (`feat:`, `fix:`, `refactor:`...). A PR does one thing; refactors are separate from behaviour changes.
- **TOOL-4 (SHOULD)** Public functions, modules and non-obvious decisions are documented: docstrings / TSDoc for the *why* and the contract, ADRs for architectural decisions.

---

## Checklist (quick pass)

The author goes through it against their own diff before the review; the reviewer goes through it again. It lists the rules that matter most and the ones broken most often, not all of them.

1. Are trust boundaries validated (ARCH-8, TS-7, PY-5)?
2. Any `any`, `as`, `!`, `# type: ignore`, bare `except` (TS-2, TS-3, PY-2, PY-7)?
3. Any effect used for derived state or data fetching (R-3, R-4)?
4. Is server state duplicated into client state (R-5)?
5. Do domain modules import framework or infrastructure code (ARCH-3)?
6. Blocking calls in async code (PY-9)?
7. A new path around the sign-in (SEC-1)? Secrets anywhere they shouldn't be (GEN-10, SEC-3)?
8. Tests cover the new behaviour through the public interface (TEST-1, TEST-2)? Any that depend on the clock, the network or their order (TEST-5)?
9. Anything unused: a parameter, field, export or option, or debug output left behind (GEN-6, GEN-7)?
10. A number or string that means something but has no name (GEN-8)?
11. An import past another module's entry point (ARCH-1)? The same code for the third time (GEN-5)?
