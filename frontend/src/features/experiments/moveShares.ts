/** How an Agent's judged Moves divide into the move classes (#218). */
import type { LeaderboardRow } from './api.ts'
import { zMoveClass, type MoveClass } from '@/shared/api/contract.ts'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'

/** Best play first, so a bar reads from good to bad, left to right: the API lists them worst first. */
export const CLASS_ORDER: readonly MoveClass[] = zMoveClass.options.toReversed()

/** How many of `row`'s Moves the Referee has judged. */
function judgedMoves({ move_classes }: LeaderboardRow): number {
  return CLASS_ORDER.reduce((sum, moveClass) => sum + (move_classes[moveClass] ?? 0), 0)
}

/** The percentage of `row`'s judged Moves in each class; `null` before one is judged. */
export function moveShares(row: LeaderboardRow): Record<MoveClass, number> | null {
  const { move_classes } = row
  const judged = judgedMoves(row)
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
  const judged = judgedMoves(row)
  if (judged === 0) return null
  // Divided once: adding the two classes' rounded shares can fall just short of the true share.
  return (100 * ((row.move_classes.best ?? 0) + (row.move_classes.great ?? 0))) / judged
}
