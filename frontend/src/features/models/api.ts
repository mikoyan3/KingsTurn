import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { z } from 'zod'
import { getJson } from '@/shared/api/client.ts'
import { zModelResponse, type ModelResponse } from '@/shared/api/contract.ts'

/**
 * One Model of the lineup (`GET /api/models`, #29), typed by the generated API contract
 * (ADR-0030): what it is, its last model-access check result (`null` if never checked) and its
 * entry in the current Price table (`null` if the table has no price for it).
 */
export type Model = ModelResponse

const zModels = z.array(zModelResponse).readonly()

function fetchModels(signal?: AbortSignal): Promise<readonly Model[]> {
  return getJson('/api/models', zModels, signal)
}

/** The Model lineup, re-read when the window regains focus (a deploy may change a price). */
export function useModels(): UseQueryResult<readonly Model[]> {
  return useQuery({
    queryKey: ['models'],
    queryFn: ({ signal }) => fetchModels(signal),
  })
}
