# 0030. Generate the frontend's API contract as Zod schemas from the OpenAPI document

- **Status:** Accepted
- **Date:** 2026-12-08
- **Issue / PR:** #156 (spec #146, audit findings API-1, TS-7, ARCH-8)

## Context

The frontend typed every API response by hand ("Only the fields the UI uses are typed") and cast
the parsed JSON to that type (`(await response.json()) as T`). Nothing checked the cast: when a
backend model changed, the UI could quietly show wrong data. CODING_STANDARDS API-1 asks for one
contract, defined by FastAPI/Pydantic's OpenAPI document, with the frontend types generated from it;
TS-7 asks for no unchecked casts. The spec adds: an npm script generates the types *and* runtime
schemas, the output is committed, CI regenerates it and fails on a difference, and every fetch
helper takes a schema and returns the parsed value.

The document the generator must read: OpenAPI 3.1 from FastAPI / Pydantic 2, with
`anyOf: [X, null]` for every optional value, `oneOf`-free unions (`str | int | float` in the Harness
diff settings), string enums from `StrEnum`s, `readOnly` computed fields (`cost_usd`), `format: uuid`
and `date-time`, and the `Problem` / `ValidationProblem` schemas of ADR-0029 with their `code` enum.

## Decision

- **Generator: [Hey API `@hey-api/openapi-ts`](https://heyapi.dev) with only its `zod` plugin**
  (Zod 4). `frontend/openapi-ts.config.ts` writes one file, `src/shared/api/generated/zod.gen.ts`:
  a Zod schema for every component schema (`zGameResponse`) and, next to it, the TypeScript type
  inferred from that schema (`type GameResponse = z.infer<typeof zGameResponse>`). No HTTP client is
  generated: `src/shared/api/client.ts` stays ours. Datetimes accept an offset (`dates.offset`),
  since ISO 8601 allows one.
- **The type is the schema's output.** Generating TypeScript types separately (the
  `@hey-api/typescript` plugin) gives two artefacts that can disagree: it declares
  `readonly price_table_versions: Array<string>` while the Zod schema returns a frozen
  `readonly string[]`. With the inferred types there is one artefact, and what the compiler promises
  is exactly what the runtime check guarantees.
- **The document comes from the app, not a server.** `scripts/dump_openapi.py` builds the app with
  fixed settings (no database, no Model client) and writes `create_app().openapi()` to
  `frontend/openapi.json`. `npm run generate:api` runs it with the backend's uv environment and then
  the generator, which formats its output with Prettier. `openapi.json` and `generated/` are
  committed, so a backend change shows up in review as a contract diff.
- **Staleness is a gate.** `scripts/check_api_contract.sh` regenerates both and fails if `git status`
  shows any change under them. CI's frontend job and `scripts/check.sh` run it.
- **Every response is parsed.** `getJson`, `postJson` and `sendJson` take a schema and return what
  it parsed. A body that does not parse throws a `ContractError` whose message names the request and
  up to three wrong fields (`The API's response to GET /api/games/… breaks the API contract (status:
  Invalid option: …)`); screens show it in their existing error state. Problem Details bodies are
  parsed with the generated `Problem` schema, its `code` widened to any string so a code this build
  does not know still shows its `detail`; the sentences per code are a `Record` keyed by the generated
  code enum, so a code the API adds fails the type check until it has a sentence.
- **The backend declares its enums.** A contract is only as precise as the Pydantic models: the
  Game, Turn, tool-call and Harness-version responses now type `status`, `outcome`, `validity`,
  `tool_call_protocol` and `reasoning_effort` with their domain enums instead of `str` (the JSON is
  unchanged). `color` stays a string: the domain names a side with `color_name(...) -> str`
  (#168), and a side type would be its own change.
- Generated files are not linted (ESLint ignores `generated/`); Prettier and `tsc` still check them.

## Alternatives considered

| Option | Why not |
| --- | --- |
| `openapi-typescript` (types only) + hand-written Zod schemas | Half the contract would be typed by hand again, which API-1 forbids; the hand-written schemas could drift from the types. |
| `openapi-typescript` + `openapi-zod-client` / `typed-openapi` | Two generators to configure and keep in step, for one contract. |
| Orval (zod output mode) | Built around generating a full client (fetch/axios, TanStack Query hooks); its zod mode generates per-operation schemas rather than one per component schema, and we keep our own client and hooks. More configuration for less of what we use. |
| Kubb | Capable, but a plugin-per-concern build system that is heavier than one config file for one output file. |
| Hey API with `@hey-api/typescript` types beside the Zod schemas | Two artefacts that already disagree on `readonly` (see above); the inferred types avoid it. |
| Valibot / ArkType instead of Zod | Smaller runtime, but Zod is the generator's best-supported target and the standards (R-11) already name Zod for forms. |
| Generate at build time, don't commit | CI and the Docker build would need the backend's Python environment, and reviews would not see contract diffs. |
| Fetch the document from a running API | Needs a database or a running server; `create_app().openapi()` needs neither and is deterministic. |

## Consequences

- A backend change to a response model fails CI until `npm run generate:api` is run and committed;
  if the change breaks a screen, `npm run typecheck` says where.
- A response that does not match the contract fails loudly with a message naming the field, instead
  of rendering wrong data. A deployment skew (a newer API with a changed field) shows as that error
  in the affected screen; adding fields is harmless (Zod strips unknown keys).
- Test fixtures are typed by the generated types and are parsed by the same schemas when MSW serves
  them, so a fixture that breaks the contract fails its test (the IDs became UUIDs for this reason).
- The frontend job in CI now sets up uv and the backend's environment.
- Hey API's `openapi-ts` is pre-1.0 (0.99): it is pinned in `package-lock.json`, and an upgrade
  shows up as a diff in `zod.gen.ts` that the staleness check makes us commit deliberately.
- Request bodies are typed by the generated request types (`HarnessDraftRequest`); they are not
  validated before sending, since the API validates them and answers `validation_failed`.

## Amendment (2026-12-23, #317): forms validate before sending

The last consequence no longer holds for forms. Since #159 a form checks its request with the generated
request schema before it sends it (`zNewExperimentRequest.safeParse` and its siblings), so that an error
stands at its field and an emptied number field is an error instead of a silent 0. The API still validates
every request. `CODING_STANDARDS.md` R-11 states the rule.
