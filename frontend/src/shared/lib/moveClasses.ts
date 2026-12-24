import type { MoveClass } from '@/shared/api/contract.ts'

/**
 * The fixed symbol, name and short word of each move class (kingsturn-ui skill; CONTEXT.md: Move quality
 * metrics), and its colour with the colour of text on it. Good has no symbol. The name is what a
 * screen reader hears instead of the symbol; the word is Final mix's, in the key under the Game
 * viewer's moves (#255). Shared since an Experiment's results (#31) show them too.
 */
export const MOVE_CLASSES: Readonly<
  Record<
    MoveClass,
    Readonly<{
      symbol: string | null
      name: string
      word: string
      colour: string
      onColour: string
    }>
  >
> = {
  great: {
    symbol: '!!',
    name: 'Great move',
    word: 'great',
    colour: 'var(--move-great)',
    onColour: 'var(--on-move-great)',
  },
  best: {
    symbol: '★',
    name: 'Best move',
    word: 'best',
    colour: 'var(--move-best)',
    onColour: 'var(--on-move-best)',
  },
  good: {
    symbol: null,
    name: 'Good move',
    word: 'good',
    colour: 'var(--move-good)',
    onColour: 'var(--on-move-good)',
  },
  inaccuracy: {
    symbol: '?!',
    name: 'Inaccuracy',
    word: 'inaccurate',
    colour: 'var(--move-inaccuracy)',
    onColour: 'var(--on-move-inaccuracy)',
  },
  mistake: {
    symbol: '?',
    name: 'Mistake',
    word: 'mistake',
    colour: 'var(--move-mistake)',
    onColour: 'var(--on-move-mistake)',
  },
  blunder: {
    symbol: '??',
    name: 'Blunder',
    word: 'blunder',
    colour: 'var(--move-blunder)',
    onColour: 'var(--on-move-blunder)',
  },
}
