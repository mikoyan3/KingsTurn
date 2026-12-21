import type { Colour } from '../tour.ts'

/**
 * The classes of the data's colours (design 6): the step number and a message's role (`text`), the
 * line that marks what a step added (`line`), the panel's dot (`dot`) and a token chip (`chip`).
 */
export const COLOUR: Readonly<
  Record<Colour, { text: string; line: string; dot: string; chip: string }>
> = {
  blue: {
    text: 'text-data-to',
    line: 'border-l-data-to',
    dot: 'bg-data-to',
    chip: 'border-chip-to-edge bg-chip-to-fill',
  },
  orange: {
    text: 'text-data-by',
    line: 'border-l-data-by',
    dot: 'bg-data-by',
    chip: 'border-chip-by-edge bg-chip-by-fill',
  },
  // The referee writes no tokens, so its chip is only its edge.
  green: {
    text: 'text-data-ref',
    line: 'border-l-data-ref',
    dot: 'bg-data-ref',
    chip: 'border-data-ref',
  },
}
