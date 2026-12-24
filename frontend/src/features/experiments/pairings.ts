import type { Experiment, ExperimentResults, HeadToHead } from './api.ts'
import { briefAgentName, recordBetween } from './findings.ts'
import { agentColour } from '@/shared/lib/modelColours.ts'

type ResultsAgent = ExperimentResults['leaderboard'][number]['agent']

/** The colour of a pairing's draws, beside the two Agents' colours. */
export const DRAW_COLOUR = 'var(--chart-5)'

/** Two Agents that have finished a Game against each other, the record from `first`'s view. */
export interface Pairing {
  readonly first: PairedAgent
  readonly second: PairedAgent
  readonly record: HeadToHead
}

interface PairedAgent {
  readonly id: string
  /** In few words; see {@link briefAgentName}. */
  readonly name: string
  readonly colour: string
}

/**
 * Every pairing played, once each: two Agents in the order the Experiment lists them, as the
 * scoreboard does; more of them best Rating first. An Agent against itself is no pairing.
 */
export function pairings({ agents }: Experiment, results: ExperimentResults): Pairing[] {
  const ranked: readonly ResultsAgent[] =
    agents.length === 2 ? agents : results.leaderboard.map((row) => row.agent)
  const paired = (agent: ResultsAgent): PairedAgent => ({
    id: agent.id,
    name: briefAgentName(agent, ranked),
    colour: agentColour(agent, ranked),
  })
  return ranked.flatMap((first, index) =>
    ranked.slice(index + 1).flatMap((second) => {
      const record = recordBetween(results, first.id, second.id)
      return record ? [{ first: paired(first), second: paired(second), record }] : []
    }),
  )
}
