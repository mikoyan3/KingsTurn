import type { UseQueryResult } from '@tanstack/react-query'
import type { Experiment, ExperimentResults } from './api.ts'
import { ratingComparison, recordBetween, withCare } from './findings.ts'
import { formatMatchScore } from './resultsFormat.ts'
import { agentName } from '@/shared/lib/modelNames.ts'

/** How an Experiment stands: a match score ("1 : 2"), or else a few words. */
export type Standing = Readonly<{ score: string } | { words: string }>

/**
 * How an Experiment stands: the match score of its two Agents, in the order they are listed, or in
 * words who leads by Rating among three or more, or why there is no score.
 */
export function standingOf(
  experiment: Experiment,
  results: Pick<UseQueryResult<ExperimentResults>, 'data' | 'isError'>,
): Standing {
  if (experiment.games.finished === 0) return { words: 'No score yet' }
  const [first, second, ...others] = experiment.agents
  // An Agent that plays itself wins what it loses, so a score would say nothing.
  if (first === undefined || second === undefined) return { words: 'One agent, no score' }
  if (results.data === undefined) {
    return { words: results.isError ? 'Score could not be loaded' : 'Loading the score…' }
  }
  if (others.length === 0) {
    // Absent while the only Games were an Agent against itself.
    const record = recordBetween(results.data, first.id, second.id)
    return record ? { score: formatMatchScore(record) } : { words: 'No score between them yet' }
  }
  const ratings = ratingComparison(results.data)
  if (!ratings) return { words: 'No score yet' }
  if (!ratings.leader) return { words: 'No leader yet' }
  return { words: withCare(`${agentName(ratings.leader.agent)} leads`, ratings.games) }
}
