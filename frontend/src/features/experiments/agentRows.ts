import type { Experiment, ExperimentResults, LeaderboardRow } from './api.ts'
import { briefAgentName } from './findings.ts'
import { agentColour } from '@/shared/lib/modelColours.ts'

/** An Agent of the results as a tile or a graph shows it. */
export interface AgentRow {
  readonly row: LeaderboardRow
  /** In few words; see {@link briefAgentName}. */
  readonly name: string
  readonly colour: string
}

/** The Agents in the order every tile shows them: the Experiment's for two, else ranked. */
export function agentRows(
  agents: Experiment['agents'],
  { leaderboard }: ExperimentResults,
): AgentRow[] {
  const rows =
    agents.length === 2
      ? agents.flatMap(({ id }) => leaderboard.filter((row) => row.agent.id === id))
      : leaderboard
  return rows.map((row) => ({
    row,
    name: briefAgentName(row.agent, agents),
    colour: agentColour(row.agent, agents),
  }))
}
