import type { ReactElement } from 'react'
import type { Experiment, ExperimentResults } from '../api.ts'
import { pairings } from '../pairings.ts'
import { AwaitingReferee } from './AwaitingReferee.tsx'
import { HeadToHeadChart } from './HeadToHeadChart.tsx'
import { HeadToHeadMatrix } from './HeadToHeadMatrix.tsx'
import { Leaderboard } from './Leaderboard.tsx'

/** The opened "Who is ahead" tile: the full leaderboard and every pairing's record. */
export function WhoIsAhead({
  experiment,
  results,
}: Readonly<{ experiment: Experiment; results: ExperimentResults }>): ReactElement {
  const played = pairings(experiment, results)
  return (
    <div className="flex flex-col gap-8">
      <AwaitingReferee results={results} />
      <Leaderboard results={results} />
      {played.length > 0 && <HeadToHeadChart pairings={played} />}
      <HeadToHeadMatrix results={results} />
    </div>
  )
}
