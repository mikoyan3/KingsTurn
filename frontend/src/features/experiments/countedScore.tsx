import type { ReactElement } from 'react'
import { useCountedNumber } from '@/shared/lib/useCountedNumber.ts'
import { formatPointsPair } from './resultsFormat.ts'

/**
 * A match score as it is shown: at once when it appears, and when a finished Game changes it, each
 * side's points count to the new score (product design §11, "numbers count"). The count passes
 * whole points only, so a win never shows a passing half point that reads like a draw.
 */
export function CountedMatchScore({
  record,
  className,
}: Readonly<{
  record: Readonly<{ wins: number; draws: number; losses: number }>
  className: string
}>): ReactElement {
  const left = useCountedNumber(record.wins + record.draws / 2)
  const right = useCountedNumber(record.losses + record.draws / 2)
  return <p className={className}>{formatPointsPair(left, right)}</p>
}
