// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// How things move on the scene's own clock (design 10.3): a tween from one value to another, a number
// that moves in several legs, the film ease, and the arithmetic between two values.

/** A value on its way to another, on the scene's clock. */
export interface Tween<Value> {
  from: Value
  to: Value
  /** Seconds of the scene's clock. */
  start: number
  duration: number
}

/** When a tween runs, whatever it moves. */
export type Timing = Pick<Tween<unknown>, 'start' | 'duration'>

/** How far along a tween is at `seconds`: 0 before it starts, 1 once it is done. */
export function progress(tween: Timing, seconds: number): number {
  if (tween.duration <= 0) return 1
  return Math.min(Math.max((seconds - tween.start) / tween.duration, 0), 1)
}

/** When a tween is over; `-Infinity` without one, so that it never counts as moving. */
export function ends(tween: Timing | null): number {
  return tween === null ? -Infinity : tween.start + tween.duration
}

/** The film ease: smoothstep applied twice (design 10.3). */
export function filmEase(t: number): number {
  const once = t * t * (3 - 2 * t)
  return once * once * (3 - 2 * once)
}

/** Cubic in and out: the point's ease (design 11.3). */
export function cubicInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2
}

/** When {@link cubicInOut} is at `eased`: the way back from 0 to 1. */
export function cubicInOutInverse(eased: number): number {
  return eased < 0.5 ? Math.cbrt(eased / 4) : 1 - Math.cbrt(2 * (1 - eased)) / 2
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

/** Below this opacity a thing is not drawn at all. */
export const LEAST_PRESENCE = 0.01

/** When something moves, in seconds from the key press (design 11.3). */
export interface Span {
  delay: number
  duration: number
}

/** The span of what happens with the key press. */
export const AT_ONCE: Span = { delay: 0, duration: 0 }

/** One leg of a number's way: where it goes, and when. */
interface Leg extends Span {
  to: number
}

/** A number that rests, or is on its way through one or more legs, each after the one before it. */
export class MovingNumber {
  private legs: Tween<number>[] = []
  private resting: number
  private readonly ease: (t: number) => number

  constructor(resting: number, ease: (t: number) => number = (t) => t) {
    this.resting = resting
    this.ease = ease
  }

  /** Where it is going, or where it rests. */
  get heading(): number {
    return this.legs.at(-1)?.to ?? this.resting
  }

  /** When it arrives, on the scene's clock; `-Infinity` once it was finished or never moved. */
  get ends(): number {
    return ends(this.legs.at(-1) ?? null)
  }

  at(clock: number): number {
    const leg = this.legs.findLast(({ start }) => clock >= start)
    if (leg === undefined) return this.resting
    return between(leg.from, leg.to, this.ease(progress(leg, clock)))
  }

  /** Sets off at `clock` from where it is then, whatever it was doing. */
  move(clock: number, ...legs: readonly Leg[]): void {
    this.resting = this.at(clock)
    let from = this.resting
    this.legs = legs.map(({ to, delay, duration }) => {
      const tween = { from, to, start: clock + delay, duration }
      from = to
      return tween
    })
  }

  /** Is at its destination at once. */
  finish(): void {
    this.resting = this.heading
    this.legs = []
  }
}

/** Fades a thing in or out, unless it is there, or on its way there, already. */
export function fade(
  presence: MovingNumber,
  isShown: boolean,
  { clock, comes, goes }: { clock: number; comes: Span; goes: Span },
): void {
  const to = isShown ? 1 : 0
  if (presence.heading !== to) presence.move(clock, { to, ...(isShown ? comes : goes) })
}
