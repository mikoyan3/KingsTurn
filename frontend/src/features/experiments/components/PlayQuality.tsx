import type { ReactElement } from 'react'
import type { ExperimentResults } from '../api.ts'
import { AwaitingReferee } from './AwaitingReferee.tsx'
import { IllegalByMoveChart } from './IllegalByMoveChart.tsx'
import { MoveClassChart } from './MoveClassChart.tsx'

/** The opened "Play quality" tile: how good the Moves are, and when play breaks down. */
export function PlayQuality({ results }: Readonly<{ results: ExperimentResults }>): ReactElement {
  return (
    <div className="flex flex-col gap-8">
      <AwaitingReferee results={results} />
      <MoveClassChart results={results} />
      <IllegalByMoveChart results={results} />
    </div>
  )
}
