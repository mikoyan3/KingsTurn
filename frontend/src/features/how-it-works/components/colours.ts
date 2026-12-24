// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { Colour } from '../tour.ts'

/** The colours of text that is cut into tokens: the referee writes none (design 6.1). */
export type TokenColour = Exclude<Colour, 'green'>

/**
 * The classes of the data's colours (design 6): the step number and a message's role (`text`), the
 * line that marks what a step added (`line`) and the panel's dot (`dot`).
 */
export const COLOUR: Readonly<Record<Colour, { text: string; line: string; dot: string }>> = {
  blue: { text: 'text-data-to', line: 'border-l-data-to', dot: 'bg-data-to' },
  orange: { text: 'text-data-by', line: 'border-l-data-by', dot: 'bg-data-by' },
  green: { text: 'text-data-ref', line: 'border-l-data-ref', dot: 'bg-data-ref' },
}

/** The classes of a token chip in each colour. */
export const CHIP: Readonly<Record<TokenColour, string>> = {
  blue: 'border-chip-to-edge bg-chip-to-fill',
  orange: 'border-chip-by-edge bg-chip-by-fill',
}
