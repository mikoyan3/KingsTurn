import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { getJson } from '@/shared/api/client.ts'
import { zSpendingResponse, type SpendingResponse } from '@/shared/api/contract.ts'

/**
 * Global spend against the global Spending cap, by Experiment and by Model, with the Price table
 * version (`GET /api/spending`, #33), typed by the generated API contract (ADR-0030). Every
 * amount is a decimal string of USD summed from the stored model calls.
 */
export type Spending = SpendingResponse
export type ExperimentSpend = Spending['experiments'][number]
export type ModelSpend = Spending['models'][number]

/** The spend so far, re-read when the window regains focus: a Game may have finished meanwhile. */
export function useSpending(): UseQueryResult<Spending> {
  return useQuery({
    queryKey: ['spending'],
    queryFn: ({ signal }) => getJson('/api/spending', zSpendingResponse, signal),
  })
}
