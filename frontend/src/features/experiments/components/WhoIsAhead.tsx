import type { ReactElement } from 'react'
import { agentRows } from '../agentRows.ts'
import type { Experiment, ExperimentResults } from '../api.ts'
import { CountedMatchScore } from '../countedScore.tsx'
import { aheadSentence, recordBetween } from '../findings.ts'
import { pairings } from '../pairings.ts'
import { AwaitingReferee } from './AwaitingReferee.tsx'
import { HeadToHeadChart } from './HeadToHeadChart.tsx'
import { Leaderboard } from './Leaderboard.tsx'
import { MeasureBars } from './MeasureBars.tsx'

/**
 * The opened "Who is ahead" tile. Between two Agents, Final mix's part first (Final mix comparison
 * E11, research design §33.11): a sentence saying why, the score at 100px and the measure bars;
 * then the win/draw/loss bar with its data and downloads, and the full leaderboard. Among more, the
 * leaderboard and every pairing's record (product design §11.8).
 */
export function WhoIsAhead({
  experiment,
  results,
}: Readonly<{ experiment: Experiment; results: ExperimentResults }>): ReactElement {
  const played = pairings(experiment, results)
  const headToHead = played.length > 0 && <HeadToHeadChart pairings={played} />
  const [left, right, ...others] = agentRows(experiment.agents, results)
  if (left && right && others.length === 0 && experiment.agents.length === 2) {
    const record = recordBetween(results, left.row.agent.id, right.row.agent.id)
    const sentence = aheadSentence(experiment, results)
    return (
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-5">
          {sentence && <p className="max-w-prose text-muted-foreground">{sentence}</p>}
          <AwaitingReferee results={results} />
          <div className="mx-auto flex w-full max-w-205 flex-col">
            {record && (
              <CountedMatchScore
                record={record}
                className="mb-3 text-center font-scoreboard text-[100px] leading-[0.95] font-bold tabular-nums"
              />
            )}
            <MeasureBars left={left} right={right} />
          </div>
        </div>
        {headToHead}
        <Leaderboard results={results} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-8">
      <AwaitingReferee results={results} />
      <Leaderboard results={results} />
      {headToHead}
    </div>
  )
}
