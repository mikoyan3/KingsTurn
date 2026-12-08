import type { MoveClass } from './api/evaluations.ts'

/**
 * The fixed symbol and name of each move class (kingsturn-ui skill; CONTEXT.md: Move quality
 * metrics). Good has no symbol. The name is what a screen reader hears instead of the symbol.
 */
export const MOVE_CLASSES: Record<MoveClass, { symbol: string | null; name: string }> = {
  great: { symbol: '!!', name: 'Great move' },
  best: { symbol: '★', name: 'Best move' },
  good: { symbol: null, name: 'Good move' },
  inaccuracy: { symbol: '?!', name: 'Inaccuracy' },
  mistake: { symbol: '?', name: 'Mistake' },
  blunder: { symbol: '??', name: 'Blunder' },
}
