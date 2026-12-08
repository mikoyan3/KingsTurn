/**
 * Thin client for the KingsTurn API. Requests are same-origin (`/api/...`): in development Vite
 * proxies them, in production the nginx container does. `VITE_API_BASE_URL` exists only as an
 * escape hatch for pointing a local build at a remote API.
 *
 * Components never call this directly: each endpoint gets a TanStack Query hook in its feature's
 * API module (`src/features/<feature>/api.ts`).
 */
const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? ''

/**
 * A request the API refused. Every API error is RFC 9457 Problem Details with a stable `code`
 * (ADR-0029); the message is a sentence for the UI, chosen by that code. `code` is `null` when the
 * response was not Problem Details (e.g. a proxy's error page).
 */
export class ApiError extends Error {
  readonly status: number
  readonly code: string | null

  constructor(status: number, code: string | null, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

/** GET `path` and parse the JSON body. Throws an `ApiError` on a non-2xx response. */
export async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { signal: signal ?? null })
  if (!response.ok) throw await apiError(response, `GET ${path}`)
  return (await response.json()) as T
}

/** POST to `path` with no body and parse the JSON response. Throws an `ApiError` on a non-2xx. */
export async function postJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { method: 'POST' })
  if (!response.ok) throw await apiError(response, `POST ${path}`)
  return (await response.json()) as T
}

/** Send `body` as JSON with `method` and parse the JSON response. Throws an `ApiError` on a non-2xx. */
export async function sendJson<T>(method: string, path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw await apiError(response, `${method} ${path}`)
  return (await response.json()) as T
}

/** The fields of a Problem Details body the UI reads (the API's `Problem` schema). */
interface Problem {
  code: string
  detail: string
  errors?: unknown
}

async function apiError(response: Response, request: string): Promise<ApiError> {
  const payload: unknown = await response.json().catch(() => undefined)
  if (!isProblem(payload)) {
    return new ApiError(response.status, null, `${request} failed: HTTP ${response.status}`)
  }
  return new ApiError(response.status, payload.code, describe(payload))
}

function isProblem(payload: unknown): payload is Problem {
  if (typeof payload !== 'object' || payload === null) return false
  const { code, detail } = payload as Record<string, unknown>
  return typeof code === 'string' && typeof detail === 'string'
}

/**
 * The sentence the UI shows for each `code` (ADR-0029's list). A code whose `detail` already says
 * what to fix (`cannot_schedule`, `invalid_harness_version`) shows the `detail`, as does a code
 * this list does not know yet.
 */
function describe(problem: Problem): string {
  switch (problem.code) {
    case 'no_database':
      return 'The API has no database configured, so nothing can be read or saved.'
    case 'no_model_client':
      return 'The API has no Model client configured, so no Game can be played.'
    case 'no_referee':
      return 'The API has no Referee configured, so no Game can be evaluated.'
    case 'no_such_game':
      return 'There is no Game with this ID. Check the link.'
    case 'no_such_experiment':
      return 'There is no such Experiment. Reload the page to see the current Experiments.'
    case 'no_such_agent':
      return 'One of the Agents does not exist. Reload the page to see the current Agents.'
    case 'no_such_harness_version':
      return 'There is no such Harness version. Reload the page to see the current versions.'
    case 'agent_not_in_experiment':
      return 'Every Agent must belong to the Experiment. Pick Agents from its list.'
    case 'game_not_finished':
      return 'Only a finished Game can be evaluated. Wait until the Game ends.'
    case 'harness_version_name_taken':
      return 'Another Harness version already has this name. Choose another name.'
    case 'validation_failed':
      return `Check these fields: ${describeFields(problem.errors) ?? problem.detail}`
    case 'internal_error':
      return 'Something went wrong on the server. Try again; if it keeps failing, see the API log.'
    default:
      return problem.detail
  }
}

/**
 * `validation_failed`'s field list as one line of `field.path: message` entries (the leading
 * `body`, `path` or `query` dropped), or `null` if it has none.
 */
function describeFields(errors: unknown): string | null {
  if (!Array.isArray(errors)) return null
  const entries = errors.flatMap((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) return []
    const { loc, msg } = entry as { loc?: unknown; msg?: unknown }
    if (typeof msg !== 'string') return []
    const path = Array.isArray(loc) ? loc.slice(1).map(String) : []
    return [path.length > 0 ? `${path.join('.')}: ${msg}` : msg]
  })
  return entries.length > 0 ? entries.join('; ') : null
}
