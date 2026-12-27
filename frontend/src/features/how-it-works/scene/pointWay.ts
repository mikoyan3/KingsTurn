// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The point's way through a piece and the channel to the next one (design 11.1 to 11.3): where it waits
// at each step, its travel on Next, and how visible it is. At a station it is not shown: the work there takes its place. Plain
// numbers; `lightPoint.ts` draws it.
import * as THREE from 'three'
import type { WholeId } from '../tour.ts'
import { channelBetween, channelCurve, CHANNELS, type ChannelId } from './channelWays.ts'
import { gateDirection, PLACES } from './framings.ts'
import { between, cubicInOut, MovingNumber } from './motion.ts'
import { finishesFirst, POINT_CROSSING, TIMES, travels, type Movement } from './movement.ts'
import { builtShape, gapMiddle, gatePlace, sliceLift } from './profiles.ts'
import { gapOf } from './stations.ts'
import type { PointStop, Resting } from './views.ts'

/** The way's knots, counted from 0: the gate, the inside of the foot, each gap, and above the crown. */
const GATE_KNOT = 0
const FIRST_GAP_KNOT = 2

/** Knots beyond the crown are in the channel to the next piece: at so many more it is at its gate. */
const CHANNEL_LENGTH = 1

/** Where on the way through a piece a stop lies: the knots of {@link knotsAt}. */
function knotOf(whole: WholeId, stop: PointStop): number {
  if (stop === 'gate') return GATE_KNOT
  if (stop === 'crown') return FIRST_GAP_KNOT + builtShape(whole).cuts.length
  return FIRST_GAP_KNOT + gapOf(whole, stop)
}

/** It goes out over the last 1 / 2.5 of the way to a gap, and comes back as fast. */
const FADE_NEAR_GAP = 2.5

/**
 * How far outside the gate and above the crown it waits, in scene units. A gate faces the piece before
 * it, a little towards the reader: nearer to it, the point would lie over the foot and its ring.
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

/** The place above the crown of a piece that is `openness` open, in the world. */
function aboveCrown(whole: WholeId, openness: number): THREE.Vector3 {
  const shape = builtShape(whole)
  const top = (shape.exit?.y ?? 0) + sliceLift(shape, shape.cuts.length, openness)
  return new THREE.Vector3(PLACES[whole].x, top + OUTSIDE.crown, PLACES[whole].z)
}

/** The place outside the gate where the point comes in, in the world. */
function outsideGate(whole: WholeId): THREE.Vector3 {
  const { foot, entriesFrom } = builtShape(whole)
  const { x, y, z } = gatePlace(foot, gateDirection(whole, entriesFrom[0]), OUTSIDE.gate)
  return new THREE.Vector3(PLACES[whole].x + x, y, PLACES[whole].z + z)
}

/** The places the way leads through, in the world, while the piece is `openness` open. */
function knotsAt(whole: WholeId, openness: number): THREE.Vector3[] {
  const shape = builtShape(whole)
  const direction = gateDirection(whole, shape.entriesFrom[0])
  const inward = IN_THE_FOOT.reach / Math.hypot(direction.x, direction.z)
  const { x, z } = PLACES[whole]
  return [
    outsideGate(whole),
    new THREE.Vector3(x + direction.x * inward, IN_THE_FOOT.y, z + direction.z * inward),
    ...shape.cuts.map((_, gap) => new THREE.Vector3(x, gapMiddle(shape, gap, openness), z)),
    aboveCrown(whole, openness),
  ]
}

/** The place `along` the way, where every knot is one apart. */
function placeOn(whole: WholeId, along: number, openness: number): THREE.Vector3 {
  const knots = knotsAt(whole, openness)
  return new THREE.CatmullRomCurve3(knots).getPoint(along / (knots.length - 1))
}

/** How soon after an end of the channel the point is in its middle: the higher this power, the sooner. */
const JOIN_POWER = 8

/** The point's way through a channel, from above the crown of one piece to outside the next one's gate. */
class Crossing {
  private readonly from: WholeId
  private readonly to: WholeId
  /** Made once: measuring its length for every place of the trail would take too long. */
  private readonly curve: THREE.CatmullRomCurve3
  /** The parts of the curve the way starts and ends at. */
  private readonly start: number
  private readonly end: number

  constructor(channel: ChannelId) {
    const { from, to } = CHANNELS[channel]
    this.from = from
    this.to = to
    this.curve = channelCurve(channel)
    const length = this.curve.getLength()
    this.start = this.curve.getPoint(0).distanceTo(aboveCrown(from, 0)) / length
    this.end = 1 - this.curve.getPoint(1).distanceTo(outsideGate(to)) / length
  }

  /** The place at `share` of the way, from 0 to 1, while the piece it leaves is `openness` open. */
  placeAt(share: number, openness: number): THREE.Vector3 {
    const { curve, start, end } = this
    const offStart = aboveCrown(this.from, openness).sub(curve.getPointAt(start))
    const offEnd = outsideGate(this.to).sub(curve.getPointAt(end))
    return curve
      .getPointAt(between(start, end, share))
      .addScaledVector(offStart, (1 - share) ** JOIN_POWER)
      .addScaledVector(offEnd, share ** JOIN_POWER)
  }
}

export class PointWay {
  private readonly along = new MovingNumber(0, cubicInOut)
  private readonly presence = new MovingNumber(0)
  /** When it was last put somewhere without travel: its trail starts there. */
  private putAt = -Infinity
  /** The piece it is at, or on its way to, and the one it is at before {@link arrivesAt}. */
  private whole: WholeId = 'position'
  private wholeBefore: WholeId = 'position'
  private arrivesAt = -Infinity
  /** The channel it last set off through. */
  private crossing: Crossing | null = null

  /** When the last movement is over, on the scene's clock; `-Infinity` while none runs. */
  get ends(): number {
    return Math.max(this.along.ends, this.presence.ends)
  }

  /**
   * Sends the point to the stop of a view. On Next it travels, through the channel if it leads to
   * another piece; in every other case it goes out where it is and comes back at its new stop (design
   * 11.3). It is gone where the picture is not built.
   */
  show({ point, whole }: Resting, movement: Movement, clock: number): void {
    if (finishesFirst(movement)) this.finish()
    const times = TIMES[movement]
    if (point === null || whole === null) {
      if (this.presence.heading !== 0) this.presence.move(clock, { to: 0, ...times.pointOut })
      return
    }
    const before = this.wholeAt(clock)
    const isShown = this.presence.heading === 1
    const channel = channelBetween(before, whole)
    if (isShown && channel !== null && movement === 'next-piece') {
      this.cross(channel, clock)
      return
    }
    // On its way through a channel it is still at the piece it left, but does not stay there.
    const isThere = isShown && before === whole && this.whole === whole
    const stop = knotOf(whole, point)
    if (isThere && this.along.heading === stop) return
    if (isThere && travels(movement)) {
      this.along.move(clock, { to: stop, ...times.point })
      return
    }
    const gone = times.pointOut.delay + times.pointOut.duration
    this.presence.move(clock, { to: 0, ...times.pointOut }, { to: 1, ...times.pointIn })
    this.along.move(clock, { to: stop, delay: gone, duration: 0 })
    this.wholeBefore = before
    this.whole = whole
    this.arrivesAt = clock + gone
    this.putAt = this.arrivesAt
  }

  /** Up to the top of its piece, and through the channel to the gate of the next one. */
  private cross(channel: ChannelId, clock: number): void {
    const { from, to } = CHANNELS[channel]
    const crown = knotOf(from, 'crown')
    const arrives = POINT_CROSSING.delay + POINT_CROSSING.duration
    this.along.move(
      clock,
      { to: crown, ...TIMES['next-piece'].point },
      { to: crown + CHANNEL_LENGTH, ...POINT_CROSSING },
      { to: GATE_KNOT, delay: arrives, duration: 0 },
    )
    this.crossing = new Crossing(channel)
    this.wholeBefore = from
    this.whole = to
    this.arrivesAt = clock + arrives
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
    const along = this.along.at(clock)
    const openness = opennessAt(clock, whole)
    const crown = knotOf(whole, 'crown')
    if (along > crown && this.crossing !== null)
      return this.crossing.placeAt((along - crown) / CHANNEL_LENGTH, openness)
    return placeOn(whole, along, openness)
  }

  /** The piece it is at. */
  private wholeAt(clock: number): WholeId {
    return clock < this.arrivesAt ? this.wholeBefore : this.whole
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
