import type { MoveClass } from '@/shared/api/contract.ts'

/**
 * The fixed symbol, name and short word of each move class (kingsturn-ui skill; CONTEXT.md: Move quality
 * metrics). Good has no symbol. The name is what a screen reader hears instead of the symbol; the
 * word is Final mix's, in the key under the Game viewer's moves (#255).
 * Shared since an Experiment's results (#31) show them too.
 */
export const MOVE_CLASSES: Record<
  MoveClass,
  { symbol: string | null; name: string; word: string }
> = {
  great: { symbol: '!!', name: 'Great move', word: 'great' },
  best: { symbol: '★', name: 'Best move', word: 'best' },
  good: { symbol: null, name: 'Good move', word: 'good' },
  inaccuracy: { symbol: '?!', name: 'Inaccuracy', word: 'inaccurate' },
  mistake: { symbol: '?', name: 'Mistake', word: 'mistake' },
  blunder: { symbol: '??', name: 'Blunder', word: 'blunder' },
}
