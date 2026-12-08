import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { getJson } from '@/shared/api/client.ts'
import {
  zExperimentResponse,
  type AgentResponse,
  type ExperimentResponse,
} from '@/shared/api/contract.ts'

/** `GET /api/experiments`, typed by the generated API contract (ADR-0030). */
export type Experiment = ExperimentResponse
export type ExperimentAgent = AgentResponse

const zExperiments = z.array(zExperimentResponse)

export function fetchExperiments(signal?: AbortSignal): Promise<Experiment[]> {
  return getJson('/api/experiments', zExperiments, signal)
}

/** Every Experiment with its Agents and their Harness versions (which carry the Turn budget). */
export function useExperiments() {
  return useQuery({
    queryKey: ['experiments'],
    queryFn: ({ signal }) => fetchExperiments(signal),
  })
}
