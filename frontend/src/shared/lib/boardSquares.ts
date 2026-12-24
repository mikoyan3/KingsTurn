/** The Game board's geometry and timing. */

/**
 * How long a piece slides at 1×, in milliseconds (Final mix comparison C8): inside the playback's
 * `move` phase at every speed, since both are divided by the speed.
 */
const MOVE_SLIDE_MS = 550

/** How long a piece slides at playback `speed` (1, 2 or 4), in milliseconds. */
export function slideDuration(speed: number): number {
  return MOVE_SLIDE_MS / speed
}

/** Board coordinates of `square`, White at the bottom: a8 is (0, 0), h1 is (7, 7). */
export function squareXY(square: string): [number, number] {
  return [square.charCodeAt(0) - 'a'.charCodeAt(0), 8 - Number(square.charAt(1))]
}
