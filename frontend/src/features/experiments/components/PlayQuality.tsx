import type { UseQueryResult } from '@tanstack/react-query'
import { useMemo, type ReactElement } from 'react'
import { agentAccuracies, judgedGames } from '../accuracies.ts'
import { agentRows } from '../agentRows.ts'
import type { Experiment, ExperimentGame, ExperimentResults } from '../api.ts'
import { blundersTitle, FEW_GAMES, illegalMovesTitle } from '../findings.ts'
import { AccuracyDots } from './AccuracyDots.tsx'
import { AccuracyNumbers } from './AccuracyNumbers.tsx'
import { AwaitingReferee } from './AwaitingReferee.tsx'
import { IllegalByMoveChart } from './IllegalByMoveChart.tsx'
import { MoveClassChart } from './MoveClassChart.tsx'

/** The four parts of a graph (`ChartFigure`) line up with those of the graphs beside it. */
const COLUMN = 'xl:row-span-4 xl:grid xl:grid-rows-subgrid'

/**
 * The opened "Play quality" tile (#218): how good the Moves are, how that varies from Game to Game,
 * and when play breaks down. Three graphs side by side, each titled with its finding.
 */
export function PlayQuality({
  experiment,
  results,
  games,
}: Readonly<{
  experiment: Experiment
  results: ExperimentResults
  games: UseQueryResult<readonly ExperimentGame[]>
}>): ReactElement {
  const { agents } = experiment
  // Kept while a poll brings nothing new, so that the graph of dots is not drawn again (its focus).
  const rows = useMemo(() => agentRows(agents, results), [agents, results])
  const accuracies = useMemo(
    () => games.data && agentAccuracies(rows, games.data, agents),
    [rows, games.data, agents],
  )
  return (
    <div className="flex flex-col gap-4">
      <AwaitingReferee results={results} />
      <div className="grid gap-x-8 gap-y-10 xl:grid-cols-3 xl:grid-rows-[repeat(4,auto)] xl:gap-y-2">
        <MoveClassChart
          finding={blundersTitle(experiment, results)}
          rows={rows}
          className={COLUMN}
        />
        {!accuracies ? (
          <p className="text-sm text-muted-foreground xl:row-span-4">
            {games.isError ? 'The Games could not be loaded.' : 'Loading the Games…'}
          </p>
        ) : judgedGames(accuracies) < FEW_GAMES ? (
          <AccuracyNumbers accuracies={accuracies} className="min-w-0 xl:row-span-4" />
        ) : (
          <AccuracyDots accuracies={accuracies} className={COLUMN} />
        )}
        <IllegalByMoveChart
          finding={illegalMovesTitle(experiment, results)}
          rows={rows}
          className={COLUMN}
        />
      </div>
    </div>
  )
}
