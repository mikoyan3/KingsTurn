/**
 * How a form reads a number that the reader typed: plain decimal digits only. `Number` alone also
 * takes `0x10`, `1e1` and an empty text (as `0`), so every number field reads its text here.
 */

/** `2.0` is a whole number too. */
const WHOLE = /^\d+(\.0*)?$/
const DECIMAL = /^(\d+(\.\d*)?|\.\d+)$/

function typed(text: string, notation: RegExp): number | undefined {
  const trimmed = text.trim()
  return notation.test(trimmed) ? Number(trimmed) : undefined
}

/** The count typed into a field (`16`); `undefined` for any other text, an empty one too. */
export function typedWholeNumber(text: string): number | undefined {
  return typed(text, WHOLE)
}

/** The amount typed into a field (`0.5`); `undefined` for any other text, an empty one too. */
export function typedDecimal(text: string): number | undefined {
  return typed(text, DECIMAL)
}
