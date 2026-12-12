import type { ReactElement } from 'react'
import type { ExperimentResults } from '../api.ts'
import { leaderboardColumns } from './leaderboardColumns.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'

/** Every Agent with its Rating, interval, provisional mark and rates (#31). */
export function Leaderboard({ results }: Readonly<{ results: ExperimentResults }>): ReactElement {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">
        Ratings are Bradley–Terry on the Elo scale, the Experiment’s average Agent at 1500, with a
        95% interval; provisional below 10 Games.
      </p>
      <DataTable label="Leaderboard" columns={leaderboardColumns} data={results.leaderboard} />
    </div>
  )
}
