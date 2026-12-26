/**
 * Thin client for the KingsTurn API. Requests are same-origin (`/api/...`): in development Vite
 * proxies them, in production the nginx container does. `VITE_API_BASE_URL` exists only as an
 * escape hatch for pointing a local build at a remote API.
 *
 * Every helper takes the response's schema from the generated API contract (`./contract.ts`,
 * ADR-0030) and returns the value the schema parsed: a response that breaks the contract throws a
 * {@link ContractError} instead of reaching a screen.
 *
 * Components never call this directly: each endpoint gets a TanStack Query hook in its feature's
 * API module (`src/features/<feature>/api.ts`).
 */
import { z } from 'zod'
import { type Problem, zProblem, zValidationProblem } from './contract.ts'

const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? ''

/**
 * A request the API refused. Every API error is RFC 9457 Problem Details with a stable `code`
 * (ADR-0029); the message is a sentence for the UI, chosen by that code. `code` is `null` when the
 * response was not Problem Details (e.g. a proxy's error page).
 */
export class ApiError extends Error {
  readonly status: number
  readonly code: string | null
  /**
   * For `validation_failed`: each refused field's message by its path in the request body
   * (`system_prompt`, `turn_budget.max_model_calls`), so a form can show it at the field.
   */
  readonly fields: ReadonlyMap<string, string>

  constructor(
    status: number,
    code: string | null,
    message: string,
    fields: ReadonlyMap<string, string> = new Map(),
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }

  /** The API's message for the field at `path`, if it refused that field. */
  fieldMessage(path: string): string | undefined {
    return this.fields.get(path)
  }
}

/** At most this many issues are named in a `ContractError` message; the rest are counted. */
const ISSUES_SHOWN = 3

/**
 * A successful response whose body breaks the API contract: the backend and this build disagree
 * (ADR-0030). The message names the request and each field that is wrong, so it can be shown as is.
 */
class ContractError extends Error {
  /**
   * `request` is `METHOD /path`; `issues` has one `field.path: what is wrong` entry per problem the
   * schema found.
   */
  constructor(request: string, issues: readonly string[]) {
    const shown = issues.slice(0, ISSUES_SHOWN)
    const more = issues.length - shown.length
    const listed = more > 0 ? [...shown, `${more} more`] : shown
    super(`The API's response to ${request} breaks the API contract (${listed.join('; ')}).`)
    this.name = 'ContractError'
  }
}

/**
 * For the `catch` of a request: a lost connection (the browser's `TypeError`, whose words differ per
 * browser: "Failed to fetch", "network error") fails in our own words. Anything else, such as a
 * cancelled request, fails as it did.
 */
function rethrowConnectionError(error: unknown): never {
  if (error instanceof TypeError) {
    throw new Error('The connection to the API failed.', { cause: error })
  }
  throw error
}

/** Sends a request to the API; every helper below goes through it. */
function send(path: string, init: RequestInit): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, init).catch(rethrowConnectionError)
}

/** GET `path` and parse the JSON body with `schema`. */
export async function getJson<T>(
  path: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  const response = await send(path, { signal: signal ?? null })
  return parse(response, `GET ${path}`, schema)
}

/** POST to `path` with no body and parse the JSON response with `schema`. */
export async function postJson<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const response = await send(path, { method: 'POST' })
  return parse(response, `POST ${path}`, schema)
}

/** Send `body` as JSON with `method` and parse the JSON response with `schema`. */
export async function sendJson<T>(
  method: string,
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await send(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return parse(response, `${method} ${path}`, schema)
}

/**
 * The body of a 2xx `response` as `schema` parses it. Throws an `ApiError` on any other status and
 * a `ContractError` when the body is not JSON or breaks the schema. A body that cannot be read (the
 * connection dropped, the request was cancelled) throws what {@link rethrowConnectionError} makes of it.
 */
async function parse<T>(response: Response, request: string, schema: z.ZodType<T>): Promise<T> {
  if (!response.ok) throw await apiError(response, request)
  const payload: unknown = await response.json().catch((error: unknown) => {
    if (error instanceof SyntaxError) return undefined
    return rethrowConnectionError(error)
  })
  const parsed = schema.safeParse(payload)
  if (!parsed.success) throw new ContractError(request, parsed.error.issues.map(describeIssue))
  return parsed.data
}

function describeIssue(issue: z.core.$ZodIssue): string {
  const field = issue.path.map(String).join('.')
  return field === '' ? issue.message : `${field}: ${issue.message}`
}

/**
 * A Problem Details body as the UI reads it: the generated `Problem` schema with `code` widened to
 * any string, so a code this build does not know yet (a newer API) still shows its `detail`.
 */
const anyProblem = zProblem.extend({
  code: z.string(),
  errors: zValidationProblem.shape.errors.optional(),
})

type AnyProblem = z.infer<typeof anyProblem>

async function apiError(response: Response, request: string): Promise<ApiError> {
  const payload: unknown = await response.json().catch(() => undefined)
  const parsed = anyProblem.safeParse(payload)
  if (!parsed.success) {
    return new ApiError(response.status, null, `${request} failed: HTTP ${response.status}`)
  }
  const problem = parsed.data
  return new ApiError(response.status, problem.code, describe(problem), fieldMessages(problem))
}

/** `validation_failed`'s body fields as `path → message` (the leading `body` dropped). */
function fieldMessages(problem: AnyProblem): Map<string, string> {
  const fields = new Map<string, string>()
  for (const { loc, msg } of problem.errors ?? []) {
    if (loc[0] === 'body' && loc.length > 1) fields.set(loc.slice(1).map(String).join('.'), msg)
  }
  return fields
}

/**
 * The sentence the UI shows for each `code` (ADR-0029's list); `null` shows the Problem's
 * `detail`, for a code whose `detail` already says what to fix. Keyed by the generated code list,
 * so a code the API adds fails the type check here until it has a sentence.
 */
const SENTENCES: Record<Problem['code'], string | null> = {
  no_database: 'The API has no database configured, so nothing can be read or saved.',
  no_model_client: 'The API has no model client configured, so no game can be played.',
  no_referee: 'The API has no referee configured, so no game can be evaluated.',
  no_such_game: 'There is no game with this ID. Check the link.',
  no_such_experiment:
    'There is no such experiment. Reload the page to see the current experiments.',
  no_such_agent: 'One of the agents does not exist. Reload the page to see the current agents.',
  no_such_harness_version: 'There is no such AI setup. Reload the page to see the current setups.',
  agent_not_in_experiment: 'Every agent must belong to the experiment. Pick agents from its list.',
  cannot_schedule: null,
  invalid_harness_version: null,
  game_not_finished: 'Only a finished game can be evaluated. Wait until the game ends.',
  harness_version_name_taken: 'Another AI setup already has this name. Choose another name.',
  invalid_experiment: null,
  experiment_name_taken: 'Another experiment already has this name. Choose another name.',
  idempotency_key_reused:
    'This request was already sent with different settings. Start it again from the form.',
  invalid_cursor: 'This page of the list no longer exists. Reload to start from the first page.',
  validation_failed: null,
  not_found: null,
  method_not_allowed: null,
  http_error: null,
  internal_error:
    'Something went wrong on the server. Try again; if it keeps failing, see the API log.',
}

function isKnownCode(code: string): code is Problem['code'] {
  return Object.hasOwn(SENTENCES, code)
}

function describe(problem: AnyProblem): string {
  if (problem.code === 'validation_failed') {
    return `Check these fields: ${describeFields(problem.errors) ?? problem.detail}`
  }
  return (isKnownCode(problem.code) ? SENTENCES[problem.code] : null) ?? problem.detail
}

/**
 * `validation_failed`'s field list as one line of `field.path: message` entries (the leading
 * `body`, `path` or `query` dropped), or `null` if it has none.
 */
function describeFields(errors: AnyProblem['errors']): string | null {
  if (errors === undefined || errors.length === 0) return null
  return errors
    .map(({ loc, msg }) => {
      const path = loc.slice(1).map(String)
      return path.length > 0 ? `${path.join('.')}: ${msg}` : msg
    })
    .join('; ')
}
