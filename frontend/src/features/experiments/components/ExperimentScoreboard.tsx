import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import type { Experiment, ExperimentResults } from '../api.ts'
import { recordBetween } from '../findings.ts'
import { CountedMatchScore } from '../countedScore.tsx'
import { formatDecimal } from '../resultsFormat.ts'
import { Scoreboard, type ScoreboardSide } from '@/shared/components/Scoreboard.tsx'
import { agentColour } from '@/shared/lib/modelColours.ts'
import { agentName, modelName } from '@/shared/lib/modelNames.ts'

type Agent = Experiment['agents'][number]

/** The score between an Experiment's two Agents, with each one's setup and Accuracy (#215). */
export function ExperimentScoreboard({
  first,
  second,
  played,
  results,
}: Readonly<{
  first: Agent
  second: Agent
  /** Whether any Game has finished: before that the results are not read. */
  played: boolean
  results: UseQueryResult<ExperimentResults>
}>): ReactElement {
  const side = (agent: Agent): ScoreboardSide => {
    const accuracy = results.data?.leaderboard.find((row) => row.agent.id === agent.id)?.accuracy
    return {
      agentName: agentName(agent),
      model: modelName(agent),
      colour: agentColour(agent, [first, second]),
      details: (
        <>
          {agent.harness_version.name}
          {typeof accuracy === 'number' && (
            <span className="font-semibold">{` · ${formatDecimal(accuracy, 1)} Accuracy`}</span>
          )}
        </>
      ),
    }
  }
  return (
    <Scoreboard left={side(first)} right={side(second)}>
      <Score first={first} second={second} played={played} results={results} />
    </Scoreboard>
  )
}

function Score({
  first,
  second,
  played,
  results,
}: Readonly<{
  first: Agent
  second: Agent
  /** Whether any Game has finished: before that the results are not read. */
  played: boolean
  results: UseQueryResult<ExperimentResults>
}>): ReactElement {
  const noScore = <p className="text-sm text-muted-foreground">No score between them yet</p>
  if (!played) return noScore
  if (!results.data) {
    return (
      <p className="text-xs text-muted-foreground">
        {results.isError ? 'No score to show' : 'Loading the score…'}
      </p>
    )
  }
  const record = recordBetween(results.data, first.id, second.id)
  if (!record) return noScore
  const games = record.wins + record.draws + record.losses
  return (
    <>
      <CountedMatchScore
        record={record}
        className="font-scoreboard text-5xl whitespace-nowrap tabular-nums"
      />
      <p className="text-xs text-muted-foreground">
        {games === 1 ? '1 Game between them' : `${String(games)} Games between them`}
      </p>
    </>
  )
}
