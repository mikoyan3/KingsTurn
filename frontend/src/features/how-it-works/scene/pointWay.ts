// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The point's way through a piece (design 11.1 to 11.3): where it waits at each step, its travel on
// Next, and how visible it is. At a station it is not shown: the work there takes its place. Plain
// numbers; `lightPoint.ts` draws it.
import * as THREE from 'three'
import type { WholeId } from '../tour.ts'
import { gateDirection, PLACES } from './framings.ts'
import { cubicInOut, MovingNumber } from './motion.ts'
import { finishesFirst, TIMES, travels, type Movement } from './movement.ts'
import { builtShape, gapMiddle, gatePlace, sliceLift } from './profiles.ts'
import { gapOf } from './stations.ts'
import type { PointStop, Resting } from './views.ts'

/** The way's knots, counted from 0: the gate, the inside of the foot, each gap, and above the crown. */
const GATE_KNOT = 0
const FIRST_GAP_KNOT = 2

/** Where on the way through a piece a stop lies: the knots of {@link knotsAt}. */
function knotOf(whole: WholeId, stop: PointStop): number {
  if (stop === 'gate') return GATE_KNOT
  if (stop === 'crown') return FIRST_GAP_KNOT + builtShape(whole).cuts.length
  return FIRST_GAP_KNOT + gapOf(whole, stop)
}

/** It goes out over the last 1 / 2.5 of the way to a gap, and comes back as fast. */
const FADE_NEAR_GAP = 2.5

/**
 * How far outside the gate and above the crown it waits, in scene units. The gate faces the Bishop,
 * a little towards the reader: nearer to it, the point would lie over the foot and its ring.
 */
const OUTSIDE = { gate: 0.35, crown: 0.12 }
/** Inside the foot, on its way from the gate up to the axis: how far from the axis, and how high. */
const IN_THE_FOOT = { reach: 0.55, y: 0.55 }

/** How long ago the last place of the trail was, in seconds. */
const TRAIL_SECONDS = 0.8
/** How many places the trail shows: with the prototype's 48 a fast stretch came apart into beads. */
const TRAIL_LENGTH = 120
/** Those places by their age, from 0 (now) to 1 (the last). */
export const TRAIL_AGES: readonly number[] = Array.from(
  { length: TRAIL_LENGTH },
  (_, index) => index / (TRAIL_LENGTH - 1),
)

/** How far open a piece is at a moment of the scene's clock, from 0 to 1. */
type OpennessAt = (clock: number, whole: WholeId) => number

/** The places the way leads through, in the world, while the piece is `openness` open. */
function knotsAt(whole: WholeId, openness: number): THREE.Vector3[] {
  const shape = builtShape(whole)
  const direction = gateDirection(whole, shape.entriesFrom[0])
  const gate = gatePlace(shape.foot, direction, OUTSIDE.gate)
  const inward = IN_THE_FOOT.reach / Math.hypot(direction.x, direction.z)
  const top = (shape.exit?.y ?? 0) + sliceLift(shape, shape.cuts.length, openness)
  const { x, z } = PLACES[whole]
  return [
    new THREE.Vector3(gate.x, gate.y, gate.z),
    new THREE.Vector3(direction.x * inward, IN_THE_FOOT.y, direction.z * inward),
    ...shape.cuts.map((_, gap) => new THREE.Vector3(0, gapMiddle(shape, gap, openness), 0)),
    new THREE.Vector3(0, top + OUTSIDE.crown, 0),
  ].map((knot) => knot.add(new THREE.Vector3(x, 0, z)))
}

/** The place `along` the way, where every knot is one apart. */
function placeOn(whole: WholeId, along: number, openness: number): THREE.Vector3 {
  const knots = knotsAt(whole, openness)
  return new THREE.CatmullRomCurve3(knots).getPoint(along / (knots.length - 1))
}

export class PointWay {
  private readonly along = new MovingNumber(0, cubicInOut)
  private readonly presence = new MovingNumber(0)
  /** When it was last put somewhere without travel: its trail starts there. */
  private putAt = -Infinity
  /** The piece it is at from then on, and the one it was at before. */
  private whole: WholeId = 'position'
  private wholeBefore: WholeId = 'position'

  /** When the last movement is over, on the scene's clock; `-Infinity` while none runs. */
  get ends(): number {
    return Math.max(this.along.ends, this.presence.ends)
  }

  /**
   * Sends the point to the stop of a view. On Next it travels; in every other case it goes out where
   * it is and comes back at its new stop (design 11.3). It is gone at a piece that is not built.
   */
  show({ point, whole }: Resting, movement: Movement, clock: number): void {
    if (finishesFirst(movement)) this.finish()
    const times = TIMES[movement]
    if (point === null) {
      if (this.presence.heading !== 0) this.presence.move(clock, { to: 0, ...times.pointOut })
      return
    }
    const isThere = this.presence.heading === 1 && this.whole === whole
    const stop = knotOf(whole, point)
    if (isThere && this.along.heading === stop) return
    if (isThere && travels(movement)) {
      this.along.move(clock, { to: stop, ...times.point })
      return
    }
    const gone = times.pointOut.delay + times.pointOut.duration
    this.presence.move(clock, { to: 0, ...times.pointOut }, { to: 1, ...times.pointIn })
    this.along.move(clock, { to: stop, delay: gone, duration: 0 })
    this.wholeBefore = this.wholeAt(clock)
    this.whole = whole
    this.putAt = clock + gone
  }

  /** Every movement under way is at its end at once. */
  finish(): void {
    this.along.finish()
    this.presence.finish()
    this.wholeBefore = this.whole
  }

  /** How visible it is, from 0 to 1. */
  presenceAt(clock: number): number {
    const along = this.along.at(clock)
    // At a station it is not shown, because the station is its work (design 11.1).
    const gaps = builtShape(this.wholeAt(clock)).cuts
    const toGap = Math.min(...gaps.map((_, gap) => Math.abs(along - FIRST_GAP_KNOT - gap)))
    return this.presence.at(clock) * Math.min(1, toGap * FADE_NEAR_GAP)
  }

  placeAt(clock: number, opennessAt: OpennessAt): THREE.Vector3 {
    const whole = this.wholeAt(clock)
    return placeOn(whole, this.along.at(clock), opennessAt(clock, whole))
  }

  /** The piece it is at. */
  private wholeAt(clock: number): WholeId {
    return clock < this.putAt ? this.wholeBefore : this.whole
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
