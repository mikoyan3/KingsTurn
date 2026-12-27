// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The shapes of the pieces (design 8.1 to 8.3), copied from the reference geometry
// (docs/thesis/prototypes/how-it-works/reference/geometry.mjs). `lathe.ts` turns a profile into a piece,
// and `unturned.ts` makes the parts that are not turned. Plain numbers, no three.js. It stays one file, a
// little long, because it is one table with a shape for each of the six pieces.
import type { Colour, WholeId } from '../tour.ts'
import type { ProfileStep } from './lathe.ts'

/** Balls on the rim of the top slice, the first at `firstAngle` degrees. */
export interface Crown {
  count: number
  ball: number
  radius: number
  y: number
  firstAngle: number
}

/** Pieces of a ring that stand on the rim of the top slice with gaps between them: the Rook's. */
export interface Battlements {
  count: number
  /** The radii of the ring. */
  inner: number
  outer: number
  /** How many degrees each takes up, and where the first begins. */
  width: number
  firstAngle: number
  /** The height of their lower edge from the piece's floor, and their own, without the round edges. */
  y: number
  height: number
  bevel: { size: number; segments: number }
}

type OutlinePoint = readonly [x: number, y: number]

/** A figure cut out of a flat outline with round edges: the Knight's head, which looks left, and the King's cross. */
export interface Figure {
  /** The height of its lowest edge, from the piece's floor. */
  base: number
  /** How thick it is between its round edges, evenly to both sides of the axis. */
  depth: number
  /**
   * The round edge: how far it reaches out to each side, how wide it is, and whether it lies inside the
   * outline, so that the figure is no wider than it, or around it.
   */
  bevel: { thickness: number; size: number; segments: number; lies: 'inside' | 'around' }
  /** The outline, its heights counted from `base`: where it starts, then lines and cubic Béziers. */
  start: OutlinePoint
  outline: readonly (
    readonly ['line', OutlinePoint] | readonly ['curve', OutlinePoint, OutlinePoint, OutlinePoint]
  )[]
}

export interface PieceShape {
  profile: readonly ProfileStep[]
  /** Heights of the cuts, from the bottom up. */
  cuts: readonly number[]
  /** How far apart the slices stand when the piece is open. */
  gap: number
  /** Where the outgoing channel starts, and its colour (design 8.4), or `null` for the King. */
  exit: { y: number; colour: Colour } | null
  /** The radius of the foot. */
  foot: number
  /**
   * What the entry gates on its foot face: the pieces whose channels arrive there, or, for the Pawn's
   * gate without a channel, a direction. The story first comes in by the first.
   */
  entriesFrom: readonly [WholeId | Direction, ...(WholeId | Direction)[]]
  /**
   * What stands on the top slice and is not turned (design 8.2): the Queen's crown, the Knight's head or the
   * King's cross, the Rook's battlements.
   */
  crown?: Crown
  figure?: Figure
  battlements?: Battlements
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
const QUEEN: PieceShape = {
  foot: 1.6,
  cuts: [0.92, 3.5, 4.12],
  gap: 1.9,
  exit: { y: 5.825, colour: 'orange' },
  // Her left gate, for the AI setup's channel, and her right one, for the Knight's (design 8.3).
  entriesFrom: ['setup', 'tools'],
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

/** The Knight: the tools. He looks at the Queen. */
const KNIGHT: PieceShape = {
  foot: 1.5,
  cuts: [0.5, 0.85, 1.3],
  gap: 2,
  // Two channels start here (design 8.4). The ring has the colour of the one the point takes first.
  exit: { y: 4.27, colour: 'blue' },
  entriesFrom: ['model'],
  profile: [
    ['foot', 1.5, 0.8],
    ['curve', [1.02, 0.8], [0.86, 0.9], [0.8, 1.1], [0.84, 1.22]],
    ['line', 0.84, 1.3],
    ['curve', [0.84, 1.3], [0.86, 1.38], [0.94, 1.42], [1.05, 1.42]],
    ['line', 1.08, 1.47],
    ['line', 1.04, 1.53],
    ['line', 0.6, 1.55],
    ['line', 0, 1.55],
  ],
  figure: {
    base: 1.5,
    depth: 0.5,
    bevel: { thickness: 0.24, size: 0.14, segments: 8, lies: 'inside' },
    start: [0.78, 0],
    outline: [
      ['line', [-0.7, 0]],
      ['curve', [-0.84, 0.36], [-0.7, 0.82], [-0.42, 1.12]],
      ['curve', [-0.28, 1.28], [-0.36, 1.44], [-0.54, 1.46]],
      ['curve', [-0.78, 1.5], [-0.96, 1.36], [-1.12, 1.3]],
      ['curve', [-1.3, 1.24], [-1.44, 1.38], [-1.42, 1.56]],
      ['curve', [-1.4, 1.76], [-1.26, 1.9], [-1.12, 2.06]],
      ['curve', [-0.94, 2.28], [-0.84, 2.5], [-0.6, 2.7]],
      ['line', [-0.5, 3.1]],
      ['line', [-0.22, 2.82]],
      ['curve', [0.28, 2.76], [0.72, 2.34], [0.88, 1.72]],
      ['curve', [1.02, 1.18], [0.96, 0.58], [0.78, 0]],
    ],
  },
}

/** The Rook: the rules and the record. */
const ROOK: PieceShape = {
  foot: 1.5,
  cuts: [0.75, 1.9, 3, 3.55],
  gap: 2,
  // The floor between the battlements.
  exit: { y: 3.9, colour: 'green' },
  entriesFrom: ['tools'],
  battlements: {
    count: 6,
    inner: 0.8,
    outer: 1.1,
    width: 36,
    firstAngle: 12,
    y: 4.07,
    height: 0.4,
    bevel: { size: 0.03, segments: 3 },
  },
  profile: [
    ['foot', 1.5, 0.75],
    ['curve', [1.03, 0.75], [0.96, 0.95], [0.9, 2.2], [0.9, 3.28]],
    ['curve', [0.9, 3.28], [0.96, 3.34], [1.08, 3.36], [1.12, 3.42]],
    ['arc', 1.1, 3.47, 0.05, -90, 90],
    ['line', 1.06, 3.55],
    ['line', 1.08, 3.62],
    ['line', 1.14, 4],
    ['line', 1.12, 4.06],
    ['line', 0.8, 4.06],
    ['line', 0.78, 3.9],
    ['line', 0, 3.9],
  ],
}

/** The King: the referee. */
const KING: PieceShape = {
  foot: 1.65,
  cuts: [0.95, 3.7, 4.15],
  gap: 2,
  // The story ends in him.
  exit: null,
  entriesFrom: ['rules'],
  figure: {
    base: 5.74,
    depth: 0.12,
    bevel: { thickness: 0.04, size: 0.03, segments: 3, lies: 'around' },
    start: [-0.13, 0],
    outline: [
      ['line', [-0.09, 0.3]],
      ['line', [-0.3, 0.3]],
      ['line', [-0.3, 0.5]],
      ['line', [-0.09, 0.5]],
      ['line', [-0.09, 0.8]],
      ['line', [0.09, 0.8]],
      ['line', [0.09, 0.5]],
      ['line', [0.3, 0.5]],
      ['line', [0.3, 0.3]],
      ['line', [0.09, 0.3]],
      ['line', [0.13, 0]],
    ],
  },
  profile: [
    ['foot', 1.65, 0.95],
    ['curve', [1.1, 0.95], [0.82, 1.12], [0.55, 2.1], [0.5, 3.6]],
    ['curve', [0.5, 3.6], [0.55, 3.72], [0.9, 3.76], [0.98, 3.82]],
    ['arc', 0.98, 3.88, 0.06, -90, 90],
    ['line', 0.74, 3.96],
    ['arc', 0.72, 4.03, 0.07, -90, 90],
    ['line', 0.58, 4.12],
    ['line', 0.54, 4.2],
    ['curve', [0.54, 4.2], [0.56, 4.6], [0.9, 5], [1.02, 5.3]],
    ['line', 1.04, 5.36],
    ['line', 0.98, 5.42],
    ['curve', [0.98, 5.42], [0.8, 5.66], [0.4, 5.72], [0.2, 5.74]],
    ['line', 0, 5.76],
  ],
}

/** The shapes of the six pieces (design 8.1). */
export const SHAPES: Readonly<Record<WholeId, PieceShape>> = {
  position: PAWN,
  setup: BISHOP,
  model: QUEEN,
  tools: KNIGHT,
  rules: ROOK,
  referee: KING,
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
