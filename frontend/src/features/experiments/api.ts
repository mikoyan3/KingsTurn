import { useQuery } from '@tanstack/react-query'
import type { TurnBudget } from '@/features/harness-versions'
import { getJson } from '@/shared/api/client.ts'

/** Response of `GET /api/experiments`. Only the fields the UI uses are typed. */
export interface ExperimentAgent {
  id: string
  name: string
  model: string
  harness_version: { id: string; name: string; turn_budget: TurnBudget }
}

export interface Experiment {
  id: string
  name: string
  agents: ExperimentAgent[]
}

export function fetchExperiments(signal?: AbortSignal): Promise<Experiment[]> {
  return getJson<Experiment[]>('/api/experiments', signal)
}

/** Every Experiment with its Agents and their Harness versions (which carry the Turn budget). */
export function useExperiments() {
  return useQuery({
    queryKey: ['experiments'],
    queryFn: ({ signal }) => fetchExperiments(signal),
  })
}
