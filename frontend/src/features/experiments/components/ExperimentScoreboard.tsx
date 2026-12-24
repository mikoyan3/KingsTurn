import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import type { Experiment, ExperimentResults } from '../api.ts'
import { recordBetween } from '../findings.ts'
import { CountedMatchScore } from '../countedScore.tsx'
import { gamesIn } from '../resultsFormat.ts'
import {
  SCOREBOARD_SCORE_CLASS,
  Scoreboard,
  type ScoreboardSide,
} from '@/shared/components/Scoreboard.tsx'
import { nounFor } from '@/shared/lib/format.ts'
import { agentFill } from '@/shared/lib/modelColours.ts'
import { agentName, modelName } from '@/shared/lib/modelNames.ts'

type Agent = Experiment['agents'][number]

/**
 * The score between an Experiment's two Agents (#215), in Final mix's words (Final mix comparison
 * E1, #257): each one's accuracy under its name, and the games played under the score. The setup is
 * named too when both Agents play the same Model, since only it tells them apart.
 */
export function ExperimentScoreboard({
  first,
  second,
  hasPlayed,
  results,
}: Readonly<{
  first: Agent
  second: Agent
  /** Whether any Game has finished: before that the results are not read. */
  hasPlayed: boolean
  results: UseQueryResult<ExperimentResults>
}>): ReactElement {
  const side = (agent: Agent): ScoreboardSide => {
    const accuracy = results.data?.leaderboard.find((row) => row.agent.id === agent.id)?.accuracy
    return {
      agentName: agentName(agent),
      model: modelName(agent),
      fill: agentFill(agent, [first, second]),
      details: [
        first.model === second.model ? agent.harness_version.name : null,
        typeof accuracy === 'number' ? `${accuracy.toFixed(0)}% accuracy` : null,
      ]
        .filter((part) => part !== null)
        .join(' · '),
    }
  }
  return (
    <Scoreboard left={side(first)} right={side(second)}>
      <Score first={first} second={second} hasPlayed={hasPlayed} results={results} />
    </Scoreboard>
  )
}

function Score({
  first,
  second,
  hasPlayed,
  results,
}: Readonly<{
  first: Agent
  second: Agent
  /** Whether any Game has finished: before that the results are not read. */
  hasPlayed: boolean
  results: UseQueryResult<ExperimentResults>
}>): ReactElement {
  const noScore = <p className="text-sm text-muted-foreground">No score between them yet</p>
  if (!hasPlayed) return noScore
  if (!results.data) {
    return (
      <p className="text-xs text-muted-foreground">
        {results.isError ? 'No score to show' : 'Loading the score…'}
      </p>
    )
  }
  const record = recordBetween(results.data, first.id, second.id)
  if (!record) return noScore
  const games = gamesIn(record)
  return (
    <>
      <CountedMatchScore record={record} className={SCOREBOARD_SCORE_CLASS} />
      <p className="text-xs text-muted-foreground">
        {`${String(games)} ${nounFor(games, 'game')} played`}
      </p>
    </>
  )
}
