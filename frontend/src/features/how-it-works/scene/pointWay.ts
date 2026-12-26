// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The point's way through the Queen (design 11.1 to 11.3): where it waits at each step, its travel on
// Next, and how visible it is. At a station it is not shown: the work there takes its place. Plain
// numbers; `lightPoint.ts` draws it.
import * as THREE from 'three'
import { directionTo, PLACES } from './framings.ts'
import { cubicInOut, MovingNumber } from './motion.ts'
import { finishesFirst, TIMES, travels, type Movement } from './movement.ts'
import { gapMiddle, gatePlace, QUEEN, sliceLift } from './profiles.ts'
import type { PointStop, Resting } from './views.ts'

/** Where on the way each stop lies: the knots of {@link knotsAt}, counted from 0. */
const STOPS: Readonly<Record<PointStop, number>> = {
  gate: 0,
  tokens: 2,
  weights: 3,
  writing: 4,
  crown: 5,
}
/** The stops where the point is not shown, because the station is its work (design 11.1). */
const HIDDEN_AT: readonly number[] = [STOPS.tokens, STOPS.weights, STOPS.writing]
/** It goes out over the last 1 / 2.5 of the way to a gap, and comes back as fast. */
const FADE_NEAR_GAP = 2.5

/**
 * How far outside the gate and above the crown it waits, in scene units. The gate faces the Bishop,
 * a little towards the reader: nearer to it, the point would lie over the foot and its ring.
 */
const OUTSIDE = { gate: 0.35, crown: 0.12 }
/** Inside the foot, on its way from the gate up to the axis. */
const IN_THE_FOOT = { x: -0.55, y: 0.55, z: 0.12 }

/** How long ago the last place of the trail was, in seconds. */
const TRAIL_SECONDS = 0.8
/** How many places the trail shows: with the prototype's 48 a fast stretch came apart into beads. */
const TRAIL_LENGTH = 120
/** Those places by their age, from 0 (now) to 1 (the last). */
export const TRAIL_AGES: readonly number[] = Array.from(
  { length: TRAIL_LENGTH },
  (_, index) => index / (TRAIL_LENGTH - 1),
)

/** How far open the Queen is at a moment of the scene's clock, from 0 to 1. */
type OpennessAt = (clock: number) => number

/** The places the way leads through, in the world, while the Queen is `openness` open. */
function knotsAt(openness: number): THREE.Vector3[] {
  const gate = gatePlace(QUEEN.foot, directionTo('model', 'setup'), OUTSIDE.gate)
  const top = (QUEEN.exit ?? 0) + sliceLift(QUEEN, QUEEN.cuts.length, openness)
  const { x, z } = PLACES.model
  return [
    new THREE.Vector3(gate.x, gate.y, gate.z),
    new THREE.Vector3(IN_THE_FOOT.x, IN_THE_FOOT.y, IN_THE_FOOT.z),
    ...QUEEN.cuts.map((_, gap) => new THREE.Vector3(0, gapMiddle(QUEEN, gap, openness), 0)),
    new THREE.Vector3(0, top + OUTSIDE.crown, 0),
  ].map((knot) => knot.add(new THREE.Vector3(x, 0, z)))
}

/** The place `along` the way, where every knot is one apart. */
function placeOn(along: number, openness: number): THREE.Vector3 {
  const knots = knotsAt(openness)
  return new THREE.CatmullRomCurve3(knots).getPoint(along / (knots.length - 1))
}

export class PointWay {
  private readonly along = new MovingNumber(0, cubicInOut)
  private readonly presence = new MovingNumber(0)
  /** When it was last put somewhere without travel: its trail starts there. */
  private putAt = -Infinity

  /** When the last movement is over, on the scene's clock; `-Infinity` while none runs. */
  get ends(): number {
    return Math.max(this.along.ends, this.presence.ends)
  }

  /**
   * Sends the point to the stop of a view. On Next it travels; in every other case it goes out where
   * it is and comes back at its new stop (design 11.3). It is gone at a piece that is not built.
   */
  show({ point }: Resting, movement: Movement, clock: number): void {
    if (finishesFirst(movement)) this.finish()
    const times = TIMES[movement]
    if (point === null) {
      if (this.presence.heading !== 0) this.presence.move(clock, { to: 0, ...times.pointOut })
      return
    }
    const isThere = this.presence.heading === 1
    const stop = STOPS[point]
    if (isThere && this.along.heading === stop) return
    if (isThere && travels(movement)) {
      this.along.move(clock, { to: stop, ...times.point })
      return
    }
    const gone = times.pointOut.delay + times.pointOut.duration
    this.presence.move(clock, { to: 0, ...times.pointOut }, { to: 1, ...times.pointIn })
    this.along.move(clock, { to: stop, delay: gone, duration: 0 })
    this.putAt = clock + gone
  }

  /** Every movement under way is at its end at once. */
  finish(): void {
    this.along.finish()
    this.presence.finish()
  }

  /** How visible it is, from 0 to 1. */
  presenceAt(clock: number): number {
    const along = this.along.at(clock)
    const toGap = Math.min(...HIDDEN_AT.map((gap) => Math.abs(along - gap)))
    return this.presence.at(clock) * Math.min(1, toGap * FADE_NEAR_GAP)
  }

  placeAt(clock: number, opennessAt: OpennessAt): THREE.Vector3 {
    return placeOn(this.along.at(clock), opennessAt(clock))
  }

  /**
   * Where it was over the last moments, the newest first. It follows from the clock and not from the
   * frames drawn, so the trail is as long on a slow machine.
   */
  trailAt(clock: number, opennessAt: OpennessAt): THREE.Vector3[] {
    return TRAIL_AGES.map((age) => {
      const then = Math.max(clock - age * TRAIL_SECONDS, this.putAt)
      return this.placeAt(Math.min(clock, then), opennessAt)
    })
  }
}
