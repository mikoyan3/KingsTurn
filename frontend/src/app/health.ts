import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { getJson } from '@/shared/api/client.ts'
import { zHealthResponse, type HealthResponse } from '@/shared/api/contract.ts'

/** `GET /api/health`, typed by the generated API contract (ADR-0030). */
export type Health = HealthResponse

function fetchHealth(signal?: AbortSignal): Promise<Health> {
  return getJson('/api/health', zHealthResponse, signal)
}

/**
 * API health for the indicator in the app shell. Re-checked when the window regains focus, not on a
 * timer: periodic polling would keep the scale-to-zero API container in Azure awake.
 */
export function useHealth(): UseQueryResult<Health> {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => fetchHealth(signal),
  })
}
