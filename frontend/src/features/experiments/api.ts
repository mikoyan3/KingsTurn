import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { z } from 'zod'
import { getJson } from '@/shared/api/client.ts'
import { zExperimentResponse, type ExperimentResponse } from '@/shared/api/contract.ts'

/** `GET /api/experiments`, typed by the generated API contract (ADR-0030). */
export type Experiment = ExperimentResponse

const zExperiments = z.array(zExperimentResponse).readonly()

function fetchExperiments(signal?: AbortSignal): Promise<readonly Experiment[]> {
  return getJson('/api/experiments', zExperiments, signal)
}

/** Every Experiment with its Agents and their Harness versions (which carry the Turn budget). */
export function useExperiments(): UseQueryResult<readonly Experiment[]> {
  return useQuery({
    queryKey: ['experiments'],
    queryFn: ({ signal }) => fetchExperiments(signal),
  })
}
