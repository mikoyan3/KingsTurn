/** How an Agent's judged Moves divide into the move classes (#218). */
import type { LeaderboardRow } from './api.ts'
import type { MoveClass } from '@/shared/api/contract.ts'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'

/** Best play first, so a bar reads from good to bad, left to right. */
export const CLASS_ORDER: readonly MoveClass[] = [
  'great',
  'best',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
]

/** The percentage of `row`'s judged Moves in each class; `null` before one is judged. */
export function moveShares({ move_classes }: LeaderboardRow): Record<MoveClass, number> | null {
  const judged = CLASS_ORDER.reduce((sum, moveClass) => sum + (move_classes[moveClass] ?? 0), 0)
  if (judged === 0) return null
  const share = (moveClass: MoveClass) => (100 * (move_classes[moveClass] ?? 0)) / judged
  return {
    great: share('great'),
    best: share('best'),
    good: share('good'),
    inaccuracy: share('inaccuracy'),
    mistake: share('mistake'),
    blunder: share('blunder'),
  }
}

/** `Great move !!`, `Good move`: the class's name with its fixed symbol, if it has one. */
export function classLabel(moveClass: MoveClass): string {
  const { name, symbol } = MOVE_CLASSES[moveClass]
  return symbol ? `${name} ${symbol}` : name
}

/** What a part of a bar says on its own colour: the symbol, or "Good", which has none. */
export function classMark(moveClass: MoveClass): string {
  return MOVE_CLASSES[moveClass].symbol ?? 'Good'
}

/** The share of `row`'s judged Moves that were best or great, in percent; `null` before one is judged. */
export function bestOrGreatShare(row: LeaderboardRow): number | null {
  const shares = moveShares(row)
  return shares && shares.best + shares.great
}
