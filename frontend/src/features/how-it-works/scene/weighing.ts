// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// How far the weighing has got (design 12.2): which layer, and how many of its new numbers are
// written. Plain numbers, so that its pace is tested without a picture.

/** The last tokens of the turn message, and how many numbers stand for each. */
export const ROWS = 6
export const COLUMNS = 8
export const CELLS = ROWS * COLUMNS

/** Once the first layer is done the next ones follow: seconds per layer, and the pauses in it. */
const CYCLE = { seconds: 4.6, holdBefore: 1.2, holdAfter: 1 }
/** After so many layers the count starts again. */
const LAYERS = 12
/** The part of the first layer's work in which cells are filled: a breath before and after. */
const FILLING = { from: 0.06, share: 0.88 }

/**
 * The layer being weighed and how many of its new numbers are written. `work` is how far the first
 * layer has got, from 0 to 1; `sinceDone` the seconds since it was done, or `null` while the next
 * layers do not follow.
 */
export function weighingAt(
  work: number,
  sinceDone: number | null,
): { layer: number; fill: number } {
  if (sinceDone === null) {
    const done = Math.min(Math.max((work - FILLING.from) / FILLING.share, 0), 1)
    return { layer: 1, fill: done * CELLS }
  }
  const cycle = Math.floor(sinceDone / CYCLE.seconds)
  const local = sinceDone - cycle * CYCLE.seconds
  // The finished layer holds for a moment; then its new numbers become the next one's input.
  if (local <= CYCLE.holdBefore) return { layer: 1 + (cycle % LAYERS), fill: CELLS }
  const filling = CYCLE.seconds - CYCLE.holdBefore - CYCLE.holdAfter
  const share = Math.min(1, (local - CYCLE.holdBefore) / filling)
  return { layer: 1 + ((cycle + 1) % LAYERS), fill: share * CELLS }
}
