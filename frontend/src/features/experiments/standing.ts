import type { UseQueryResult } from '@tanstack/react-query'
import type { Experiment, ExperimentResults } from './api.ts'
import { formatMatchScore } from './resultsFormat.ts'

/** Below this many Games a finding is worded with care (spec #207). */
const FEW_GAMES = 5

/**
 * How an Experiment stands, in a few words: the score of its two Agents, in the order they are
 * listed, or who leads by Rating among three or more.
 */
export function standingText(
  experiment: Experiment,
  results: Pick<UseQueryResult<ExperimentResults>, 'data' | 'isError'>,
): string {
  if (experiment.games.finished === 0) return 'No score yet'
  const [first, second, ...others] = experiment.agents
  // An Agent that plays itself wins what it loses, so a score would say nothing.
  if (first === undefined || second === undefined) return 'One Agent, no score'
  if (results.data === undefined) {
    return results.isError ? 'Score could not be loaded' : 'Loading the score…'
  }
  if (others.length === 0) {
    // Absent while the only Games were an Agent against itself.
    const record = results.data.head_to_head.find(
      (cell) => cell.agent_id === first.id && cell.opponent_id === second.id,
    )
    return record ? formatMatchScore(record) : 'No score between them yet'
  }
  const [leader, runnerUp] = results.data.leaderboard
  if (leader === undefined) return 'No score yet'
  if (leader.rating.rating === runnerUp?.rating.rating) return 'No leader yet'
  return `${leader.agent.name} leads${leader.games < FEW_GAMES ? ' so far' : ''}`
}
