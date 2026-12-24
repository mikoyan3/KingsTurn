import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'
import type { MoveClass } from './api/evaluations.ts'

function isMoveClass(key: string): key is MoveClass {
  return Object.hasOwn(MOVE_CLASSES, key)
}

/**
 * The move classes with a symbol, in the best-first order `MOVE_CLASSES` lists them; Good is the
 * unmarked rest.
 */
export const MARKED_CLASSES: readonly MoveClass[] = Object.keys(MOVE_CLASSES)
  .filter(isMoveClass)
  .filter((moveClass) => MOVE_CLASSES[moveClass].symbol !== null)
