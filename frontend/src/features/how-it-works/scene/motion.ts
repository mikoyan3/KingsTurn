// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// How things move on the scene's own clock (design 10.3): a tween from one value to another, the
// film ease, and the arithmetic between two values.

/** A value on its way to another, on the scene's clock. */
export interface Tween<Value> {
  from: Value
  to: Value
  /** Seconds of the scene's clock. */
  start: number
  duration: number
}

/** How far along a tween is at `seconds`: 0 before it starts, 1 once it is done. */
export function progress(tween: Tween<unknown>, seconds: number): number {
  if (tween.duration <= 0) return 1
  return Math.min(Math.max((seconds - tween.start) / tween.duration, 0), 1)
}

/** When a tween is over; `-Infinity` without one, so that it never counts as moving. */
export function ends(tween: Tween<unknown> | null): number {
  return tween === null ? -Infinity : tween.start + tween.duration
}

/** The film ease: smoothstep applied twice (design 10.3). */
export function filmEase(t: number): number {
  const once = t * t * (3 - 2 * t)
  return once * once * (3 - 2 * once)
}

/** The number the fraction `t` of the way from `from` to `to`. */
export function between(from: number, to: number, t: number): number {
  return from + (to - from) * t
}

/** The shorter way round from one angle to another. */
export function shortestTurn(from: number, to: number): number {
  const turn = (((to - from) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)
  return turn - Math.PI
}
