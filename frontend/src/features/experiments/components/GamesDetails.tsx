import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import type { Experiment, ExperimentGame } from '../api.ts'
import { gameColumns } from './gameColumns.tsx'
import { QueuePairsForm } from './QueuePairsForm.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'

type Games = UseQueryResult<readonly ExperimentGame[]>

/** The opened "Games" tile: queueing Game pairs, and every Game with a link to the Game viewer. */
export function GamesDetails({
  experiment,
  games,
}: Readonly<{ experiment: Experiment; games: Games }>): ReactElement {
  return (
    <div className="flex flex-col gap-4">
      <QueuePairsForm experiment={experiment} />
      <GamesList games={games} />
    </div>
  )
}

function GamesList({ games }: Readonly<{ games: Games }>): ReactElement {
  if (!games.data) {
    return games.isError ? (
      <p role="alert" className="text-sm text-destructive">
        {`The Games could not be loaded: ${games.error.message}`}
      </p>
    ) : (
      <p role="status" className="text-sm text-muted-foreground">
        Loading the Games…
      </p>
    )
  }
  if (games.data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No Games yet. Queue Game pairs above to start.
      </p>
    )
  }
  return <DataTable label="Games" columns={gameColumns} data={games.data} />
}
