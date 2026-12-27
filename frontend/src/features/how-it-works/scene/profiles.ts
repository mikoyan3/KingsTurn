// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The shapes of the pieces (design 8.1 to 8.3), copied from the reference geometry
// (docs/thesis/prototypes/how-it-works/reference/geometry.mjs). A profile is radius against height,
// drawn from the floor to the top; the lathe turns it into a piece. Plain numbers, no three.js. Each
// piece's ticket adds its profile.
import type { WholeId } from '../tour.ts'

/** One step of a profile: `foot(radius, height)`, a line to (r, y), a cubic Bézier, or an arc. */
export type ProfileStep =
  | readonly ['foot', number, number]
  | readonly ['line', number, number]
  | readonly [
      'curve',
      readonly [number, number],
      readonly [number, number],
      readonly [number, number],
      readonly [number, number],
    ]
  /** Centre r, centre y, radius, from and to angle in degrees. */
  | readonly ['arc', number, number, number, number, number]

/**
 * The foot every piece stands on, drawn for radius 1.6 and height 0.9. `foot(radius, height)` is this
 * one with every point scaled, so its arcs become slightly elliptical.
 */
const FOOT = {
  radius: 1.6,
  height: 0.9,
  profile: [
    ['line', 0, 0],
    ['line', 1.5, 0],
    ['arc', 1.5, 0.1, 0.1, -90, 0],
    ['line', 1.6, 0.2],
    ['arc', 1.5, 0.2, 0.1, 0, 90],
    ['line', 1.38, 0.3],
    ['arc', 1.38, 0.4, 0.1, 270, 90],
    ['arc', 1.38, 0.6, 0.1, -90, 90],
    ['line', 1.2, 0.71],
    ['arc', 1.12, 0.79, 0.08, -90, 90],
  ],
} as const satisfies { radius: number; height: number; profile: readonly ProfileStep[] }

/** Balls on the rim of the top slice, the first at `firstAngle` degrees. */
export interface Crown {
  count: number
  ball: number
  radius: number
  y: number
  firstAngle: number
}

export interface PieceShape {
  profile: readonly ProfileStep[]
  /** Heights of the cuts, from the bottom up. */
  cuts: readonly number[]
  /** How far apart the slices stand when the piece is open. */
  gap: number
  /** Where the outgoing channel starts, and its colour (design 8.4), or `null` for the King. */
  exit: { y: number; colour: 'blue' | 'orange' } | null
  /** The radius of the foot. */
  foot: number
  /**
   * What the entry gates on its foot face: the pieces whose channels arrive there, or, for the Pawn's
   * gate without a channel, a direction. The point comes in by the first.
   */
  entriesFrom: readonly [WholeId | Direction, ...(WholeId | Direction)[]]
  /** The Queen's crown, which is not turned (design 8.2). */
  crown?: Crown
}

/** The Pawn: the position. */
const PAWN: PieceShape = {
  foot: 1.35,
  cuts: [0.78, 1.9, 2.35],
  gap: 2,
  exit: { y: 3.7, colour: 'blue' },
  // No channel arrives here: the story begins at this gate (design 8.3).
  entriesFrom: [{ x: -0.93, z: 0.36 }],
  profile: [
    ['foot', 1.35, 0.78],
    ['curve', [0.92, 0.78], [0.66, 0.92], [0.46, 1.5], [0.42, 2.12]],
    ['curve', [0.42, 2.12], [0.5, 2.2], [0.74, 2.22], [0.8, 2.27]],
    ['arc', 0.8, 2.31, 0.04, -90, 90],
    ['line', 0.5, 2.36],
    ['line', 0.4, 2.42],
    ['arc', 0, 3, 0.7, -55, 90],
  ],
}

/** The Bishop: the AI setup. */
const BISHOP: PieceShape = {
  foot: 1.45,
  // The top cut is the slit of the mitre (design 8.2).
  cuts: [0.8, 2.2, 3.4, 4.25],
  gap: 2,
  exit: { y: 5.12, colour: 'blue' },
  entriesFrom: ['position'],
  profile: [
    ['foot', 1.45, 0.8],
    ['curve', [0.98, 0.8], [0.7, 0.98], [0.47, 1.9], [0.43, 3]],
    ['curve', [0.43, 3], [0.5, 3.1], [0.76, 3.12], [0.84, 3.18]],
    ['arc', 0.84, 3.23, 0.05, -90, 90],
    ['line', 0.55, 3.3],
    ['line', 0.42, 3.4],
    ['curve', [0.42, 3.42], [0.86, 3.6], [0.82, 4.3], [0.36, 4.68]],
    ['line', 0.16, 4.76],
    ['line', 0.12, 4.8],
    ['arc', 0, 4.95, 0.17, -62, 90],
  ],
}

/** The Queen: the model. */
export const QUEEN: PieceShape = {
  foot: 1.6,
  cuts: [0.92, 3.5, 4.12],
  gap: 1.9,
  exit: { y: 5.825, colour: 'orange' },
  // Her left gate, for the AI setup's channel (design 8.3); the right one comes with the round trip.
  entriesFrom: ['setup'],
  crown: { count: 8, ball: 0.105, radius: 0.97, y: 5.36, firstAngle: 22.5 },
  profile: [
    ['foot', 1.6, 0.9],
    ['curve', [1.06, 0.89], [0.78, 1.05], [0.52, 1.8], [0.46, 3.28]],
    ['line', 0.47, 3.42],
    ['curve', [0.47, 3.42], [0.5, 3.58], [0.7, 3.64], [0.86, 3.68]],
    ['arc', 0.86, 3.74, 0.06, -90, 90],
    ['line', 0.68, 3.83],
    ['arc', 0.64, 3.9, 0.07, -90, 90],
    ['line', 0.54, 4.02],
    ['line', 0.5, 4.1],
    ['curve', [0.5, 4.12], [0.5, 4.42], [0.8, 4.82], [1.02, 5.16]],
    ['line', 1.05, 5.21],
    ['line', 1.05, 5.26],
    ['line', 1.01, 5.3],
    ['line', 0.8, 5.29],
    ['line', 0.52, 5.255],
    ['line', 0.3, 5.245],
    ['line', 0.19, 5.26],
    ['line', 0.14, 5.31],
    ['line', 0.13, 5.34],
    ['arc', 0, 5.58, 0.245, -62, 90],
  ],
}

/** The pieces that are built so far (design 8.1). */
export const SHAPES: Partial<Readonly<Record<WholeId, PieceShape>>> = {
  position: PAWN,
  setup: BISHOP,
  model: QUEEN,
}

/** The shape of a piece the caller knows to be built. */
export function builtShape(whole: WholeId): PieceShape {
  const shape = SHAPES[whole]
  if (shape === undefined)
    throw new RangeError(`The piece of "${whole}" has no shape in SHAPES yet`)
  return shape
}

/** How far apart the slices of a closed piece lie: the width of a seam (design 8.3). */
const SEAM = 0.026

/** How far slice `slice` has moved up, from 0 (closed) to 1 (open) of `openness` (design 8.3). */
export function sliceLift({ gap }: PieceShape, slice: number, openness: number): number {
  return slice * (SEAM + (gap - SEAM) * openness)
}

/** The height of the middle of gap `gap`, counted from 0, between slice `gap` and the next one. */
export function gapMiddle(shape: PieceShape, gap: number, openness: number): number {
  const lifts = sliceLift(shape, gap, openness) + sliceLift(shape, gap + 1, openness)
  return (shape.cuts[gap] ?? 0) + lifts / 2
}

/** How high the entry gates sit on the foot, above the floor (design 8.3). */
const GATE_HEIGHT = 0.155
/** How far a gate stands off the surface it sits on. */
export const GATE_GAP = 0.005

/** A direction on the floor, from the piece's axis; its length does not matter. */
export interface Direction {
  x: number
  z: number
}

/** The place of an entry gate from the piece's axis and floor, or `beyond` it, further outside. */
export function gatePlace(
  foot: number,
  { x, z }: Direction,
  beyond = 0,
): { x: number; y: number; z: number } {
  const reach = (foot + GATE_GAP + beyond) / Math.hypot(x, z)
  return { x: x * reach, y: GATE_HEIGHT, z: z * reach }
}

/** A point of a profile: radius and height. */
export type ProfilePoint = readonly [number, number]

/** How many straight steps a Bézier curve becomes. */
const CURVE_STEPS = 24
/** An arc becomes one straight step for each so many degrees, and never fewer than the least. */
const ARC_DEGREES_PER_STEP = 10
const LEAST_ARC_STEPS = 6

/** The points of a profile, bottom to top, without repeats and never inside the axis. */
export function profilePoints(profile: readonly ProfileStep[]): ProfilePoint[] {
  const points: ProfilePoint[] = []
  for (const step of profile) {
    switch (step[0]) {
      case 'foot': {
        const [, radius, height] = step
        for (const [r, y] of profilePoints(FOOT.profile))
          points.push([(r * radius) / FOOT.radius, (y * height) / FOOT.height])
        break
      }
      case 'line':
        points.push([step[1], step[2]])
        break
      case 'curve': {
        const [, p0, p1, p2, p3] = step
        for (let i = 0; i <= CURVE_STEPS; i++) {
          const t = i / CURVE_STEPS
          const u = 1 - t
          const a = u * u * u
          const b = 3 * u * u * t
          const c = 3 * u * t * t
          const d = t * t * t
          points.push([
            a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
            a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
          ])
        }
        break
      }
      case 'arc': {
        const [, cr, cy, radius, from, to] = step
        const steps = Math.max(
          LEAST_ARC_STEPS,
          Math.ceil(Math.abs(to - from) / ARC_DEGREES_PER_STEP),
        )
        for (let i = 0; i <= steps; i++) {
          const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180
          points.push([cr + radius * Math.cos(angle), cy + radius * Math.sin(angle)])
        }
        break
      }
    }
  }
  const out: ProfilePoint[] = []
  for (const [r, y] of points) {
    const last = out.at(-1)
    if (last === undefined || Math.hypot(r - last[0], y - last[1]) > 1e-4)
      out.push([Math.max(0, r), y])
  }
  return out
}

/** The radius where the profile first reaches height `y`. */
export function radiusAt(points: readonly ProfilePoint[], y: number): number {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (a === undefined || b === undefined || a[1] === b[1]) continue
    if ((a[1] - y) * (b[1] - y) <= 0) return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])
  }
  return 0
}

/** Where the segment from `a` to `b` crosses each of the heights `cuts`, in their order. */
function crossings(a: ProfilePoint, b: ProfilePoint, cuts: readonly number[]): ProfilePoint[] {
  return cuts
    .filter((cut) => (a[1] - cut) * (b[1] - cut) < 0)
    .map((cut) => {
      const t = (cut - a[1]) / (b[1] - a[1])
      return [a[0] + (b[0] - a[0]) * t, cut]
    })
}

/** The part of the profile between two heights, with the points where it crosses them. */
export function clip(points: readonly ProfilePoint[], low: number, high: number): ProfilePoint[] {
  const out: ProfilePoint[] = []
  for (let i = 0; i < points.length; i++) {
    const point = points[i]
    if (point === undefined) continue
    const before = points[i - 1]
    if (before !== undefined) out.push(...crossings(before, point, [low, high]))
    if (point[1] >= low - 1e-6 && point[1] <= high + 1e-6) out.push(point)
  }
  return out
}
