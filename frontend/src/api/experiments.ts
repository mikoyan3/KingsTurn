import { useQuery } from '@tanstack/react-query'
import { getJson } from './client.ts'

/** Response of `GET /api/experiments`. Only the fields the UI uses are typed. */
export interface TurnBudget {
  max_model_calls: number
  max_output_tokens: number
  max_illegal_move_attempts: number
  max_malformed_tool_calls: number
  max_note_chars: number
}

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
