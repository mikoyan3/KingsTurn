import type { MoveClass } from './api/evaluations.ts'

/** The move classes with a symbol, best first; Good is the unmarked rest. */
export const MARKED_CLASSES: readonly MoveClass[] = [
  'great',
  'best',
  'inaccuracy',
  'mistake',
  'blunder',
]
