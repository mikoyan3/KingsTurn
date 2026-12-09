# 0029. Every API error is Problem Details with a stable code

- **Status:** Accepted
- **Date:** 2026-12-08
- **Issue / PR:** #151 (spec #146, audit findings API-2 and PY-8)

## Context

Until now every route raised `HTTPException(status, "text")`, which FastAPI answers as
`{"detail": "..."}`, while a request FastAPI refused before the route ran was answered as
`{"detail": [...]}`. Neither the UI nor a script could tell two 422s apart (a template that does not
render, an Agent outside the Experiment, a field out of range) without matching English text. The
same mapping (`NoSuchExperiment` → 404, "No database is configured." → 503) was repeated in every
route, and `start_game` decided HTTP statuses for domain rules itself. The standards' API-2 asks for
one error shape with a machine-readable code.

## Decision

Every API error is [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) Problem Details, served as
`application/problem+json`:

```json
{
  "type": "urn:kingsturn:problem:no_such_game",
  "title": "No such Game",
  "status": 404,
  "detail": "No Game has this id.",
  "code": "no_such_game"
}
```

- `code` is what a client branches on. It is stable: a code is never renamed or reused for another
  meaning. `type` is `urn:kingsturn:problem:<code>`, a stable identifier that is not meant to be
  dereferenced (RFC 9457 §3.1.1 allows this).
- `title` is the same for every error with that code; `detail` is one sentence about this request,
  with no stack trace, SQL or internal id (ERR-2).
- `validation_failed` keeps FastAPI's field list as the extension member `errors`, each entry
  `{loc, msg, type}`.
- Routes and dependencies raise the application's exceptions (or the HTTP adapter's three
  "not configured" ones); `adapters/http/problems.py` maps each exception class to its code in one
  table and installs the handlers. No route raises an HTTP exception for a domain rule.
- The OpenAPI document shows the `Problem` and `ValidationProblem` schemas; each route lists the
  codes it can answer per status.

### The codes

| `code` | Status | Raised by | Meaning |
| --- | --- | --- | --- |
| `no_database` | 503 | `NoDatabase` | The API was started without a database. |
| `no_model_client` | 503 | `NoModelClient` | The API has no Model client, so no Game can be queued. |
| `no_referee` | 503 | `NoReferee` | The API has no Referee, so no Game can be evaluated. |
| `no_such_experiment` | 404 | `NoSuchExperiment` | No Experiment has this id. |
| `no_such_agent` | 404 | `NoSuchAgent` | An Agent the request names does not exist. |
| `no_such_game` | 404 | `NoSuchGame` | No Game has this id. |
| `no_such_harness_version` | 404 | `UnknownHarnessVersion` | No Harness version has this id (also `based_on_id`). |
| `agent_not_in_experiment` | 422 | `AgentNotInExperiment` | An Agent the request names is not one of the Experiment's Agents. |
| `cannot_schedule` | 422 | `CannotSchedule` | The queue cannot schedule the request (an Agent named twice, too few Agents, an unknown Opening suite); `detail` says why. |
| `invalid_harness_version` | 422 | `InvalidHarnessVersion` | The draft could never be played (unknown Tool set, a template that does not render, no change note); `detail` says why. |
| `game_not_finished` | 409 | `GameNotEvaluable` | Only a finished Game is evaluated. |
| `harness_version_name_taken` | 409 | `HarnessVersionNameTaken` | Another Harness version has this name. |
| `invalid_experiment` | 422 | `InvalidExperiment` | The new Experiment could never be played (no name, an unknown Opening suite, a Model outside the Lineup, a Model × Harness version pair given twice, a pair whose new Agent's name would be over 200 characters); `detail` says why (#30). |
| `experiment_name_taken` | 409 | `ExperimentNameTaken` | Another Experiment has this name (#30). |
| `idempotency_key_reused` | 422 | `IdempotencyKeyReused` | The `Idempotency-Key` was first sent with a different request; nothing was queued (ADR-0031). |
| `invalid_cursor` | 422 | `UnknownCursor` | The list's `cursor` names no item of that list (ADR-0031). |
| `validation_failed` | 422 | FastAPI's `RequestValidationError` | A field is missing, of the wrong type or out of range; `errors` lists each. |
| `not_found` | 404 | Starlette | No route at this URL. |
| `method_not_allowed` | 405 | Starlette | The URL does not take this method. |
| `http_error` | any | Starlette | Any other HTTP error raised by the framework. |
| `internal_error` | 500 | any other exception | A bug; the server log has the traceback. |

A new error gets a row here, a `ProblemType` in `problems.py` and a sentence in the frontend's
`shared/api/client.ts`.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Keep `{"detail": ...}` and add a `code` field | A shape of our own; RFC 9457 is the standard one, and clients and tools already know it. |
| Map exceptions in each route (`try`/`except` → `HTTPException`) | The duplication PY-8 found; a route would keep deciding HTTP statuses for domain rules. |
| Problem types as dereferenceable URLs (e.g. links into this ADR) | The links would break when the docs move; the URN is stable, and `code` plus this table document it. |
| A `code` derived from the exception class name | Renaming a class would silently change the public contract. |

## Consequences

- The UI and scripts branch on `code`; the frontend shows a sentence per code and the field list for
  `validation_failed`.
- The generated API client (#156) gets the error model from the OpenAPI document.
- Every new application exception that reaches HTTP needs a row in the table in `problems.py`;
  without one it answers 500 `internal_error`, which a test would show.
