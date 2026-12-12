import type { ReactElement } from 'react'
import type { ExperimentResults } from '../api.ts'
import { formatNumber } from '@/shared/lib/format.ts'

/** Says that some finished Games are not in the play quality yet; nothing when all are judged. */
export function AwaitingReferee({
  results,
}: Readonly<{ results: ExperimentResults }>): ReactElement | null {
  const awaiting = results.games_awaiting_evaluation
  if (awaiting === 0) return null
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {awaiting === 1
        ? '1 finished Game awaits the Referee; play quality will include it shortly.'
        : `${formatNumber(awaiting)} finished Games await the Referee; play quality will include ` +
          'them shortly.'}
    </p>
  )
}
