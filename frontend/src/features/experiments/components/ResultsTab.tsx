import type { ReactElement } from 'react'
import { useExperimentResults, type Experiment } from '../api.ts'
import { HeadToHeadMatrix } from './HeadToHeadMatrix.tsx'
import { IllegalByMoveChart } from './IllegalByMoveChart.tsx'
import { leaderboardColumns } from './leaderboardColumns.tsx'
import { MoveClassChart } from './MoveClassChart.tsx'
import { PhaseAccuracyChart } from './PhaseAccuracyChart.tsx'
import { QualityCostScatter } from './QualityCostScatter.tsx'
import { ToolSequencesTable } from './ToolSequencesTable.tsx'
import { ToolUseHeatmap } from './ToolUseHeatmap.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'
import { formatNumber } from '@/shared/lib/format.ts'

/**
 * The Results tab (#31, product design §5): the leaderboard, the head-to-head matrix and the
 * move-class distribution, all from the Experiment's finished Games. Aborted Games are not counted.
 */
export function ResultsTab({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const results = useExperimentResults(experiment.id, experiment.status === 'active')
  if (results.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {`The results could not be loaded: ${results.error.message}`}
      </p>
    )
  }
  if (!results.data) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading the results…
      </p>
    )
  }
  if (results.data.leaderboard.every((row) => row.games === 0)) {
    return (
      <p className="text-sm text-muted-foreground">
        No finished Games yet. Results appear once the first Game has finished.
      </p>
    )
  }
  const awaiting = results.data.games_awaiting_evaluation
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        {awaiting > 0 && (
          <p role="status" className="text-sm text-muted-foreground">
            {awaiting === 1
              ? '1 finished Game awaits its evaluation; move quality will include it shortly.'
              : `${formatNumber(awaiting)} finished Games await their evaluation; move quality ` +
                'will include them shortly.'}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          Ratings are Bradley–Terry on the Elo scale, the Experiment’s average Agent at 1500, with a
          95% interval; provisional below 10 Games.
        </p>
        <DataTable
          label="Leaderboard"
          columns={leaderboardColumns}
          data={results.data.leaderboard}
        />
      </section>
      <HeadToHeadMatrix results={results.data} />
      <MoveClassChart results={results.data} />
      <PhaseAccuracyChart results={results.data} />
      <ToolUseHeatmap results={results.data} />
      <ToolSequencesTable results={results.data} />
      <QualityCostScatter results={results.data} />
      <IllegalByMoveChart results={results.data} />
    </div>
  )
}
