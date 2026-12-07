/**
 * Thin client for the KingsTurn API. Requests are same-origin (`/api/...`): in development Vite
 * proxies them, in production the nginx container does. `VITE_API_BASE_URL` exists only as an
 * escape hatch for pointing a local build at a remote API.
 *
 * Components never call this directly: each endpoint gets a TanStack Query hook in `src/api/`.
 */
const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? ''

/** GET `path` and parse the JSON body. Throws on a non-2xx response. */
export async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { signal })
  if (!response.ok) throw new Error(`GET ${path} failed: HTTP ${response.status}`)
  return (await response.json()) as T
}

/** POST to `path` with no body and parse the JSON response. Throws on a non-2xx response. */
export async function postJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { method: 'POST' })
  if (!response.ok) throw new Error(`POST ${path} failed: HTTP ${response.status}`)
  return (await response.json()) as T
}

/**
 * Send `body` as JSON with `method` and parse the JSON response. Throws on a non-2xx response,
 * with the API's `detail` as the message when it gives one as text (422, 404, 409).
 */
export async function sendJson<T>(method: string, path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const detail: unknown = await response
      .json()
      .then((payload: { detail?: unknown }) => payload.detail)
      .catch(() => undefined)
    throw new Error(
      typeof detail === 'string' ? detail : `${method} ${path} failed: HTTP ${response.status}`,
    )
  }
  return (await response.json()) as T
}
