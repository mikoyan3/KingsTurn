/**
 * Thin client for the KingsTurn API. Requests are same-origin (`/api/...`): in development Vite
 * proxies them, in production the nginx container does. `VITE_API_BASE_URL` exists only as an
 * escape hatch for pointing a local build at a remote API.
 */
const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? ''

export interface Health {
  status: 'ok'
  version: string
  environment: string
}

export async function fetchHealth(signal?: AbortSignal): Promise<Health> {
  const response = await fetch(`${API_BASE_URL}/api/health`, { signal })
  if (!response.ok) throw new Error(`Health check failed: HTTP ${response.status}`)
  return (await response.json()) as Health
}
