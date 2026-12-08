import { useQuery } from '@tanstack/react-query'
import { getJson } from '@/shared/api/client.ts'

/**
 * Response of `GET /api/health`. Only the fields the UI shows are typed; the API may send more
 * (for example a database status) and they are ignored.
 */
export interface Health {
  status: 'ok'
  version: string
  environment: string
}

export function fetchHealth(signal?: AbortSignal): Promise<Health> {
  return getJson<Health>('/api/health', signal)
}

/**
 * API health for the indicator in the app shell. Re-checked when the window regains focus, not on a
 * timer: periodic polling would keep the scale-to-zero API container in Azure awake.
 */
export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => fetchHealth(signal),
  })
}
