// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// Where the six pieces stand (design 8.1) and the camera's framings (design 10.2): plain numbers,
// tested on their own (design 19.3). Each framing names its target, the box the reader must see and
// the direction to look from; the fit rule turns the box into a distance for the window.
import type { Size } from '../fit.ts'
import type { WholeId } from '../tour.ts'
import { gapMiddle, SHAPES, sliceLift, type Direction } from './profiles.ts'

export interface Place {
  x: number
  z: number
  /** The piece's height when it is closed. */
  height: number
}

/** Where each piece stands and how tall it is closed (design 8.1). */
export const PLACES: Readonly<Record<WholeId, Place>> = {
  position: { x: -13.5, z: 2, height: 3.7 },
  setup: { x: -8.1, z: 0.7, height: 5.12 },
  model: { x: -2.7, z: 0, height: 5.83 },
  tools: { x: 2.7, z: 0, height: 4.75 },
  rules: { x: 8.1, z: 0.7, height: 4.5 },
  referee: { x: 13.5, z: 2, height: 6.62 },
}

/** Where an entry gate of a piece faces, on the floor: another piece, or a direction (design 8.3). */
export function gateDirection(whole: WholeId, from: WholeId | Direction): Direction {
  if (typeof from !== 'string') return from
  return { x: PLACES[from].x - PLACES[whole].x, z: PLACES[from].z - PLACES[whole].z }
}

/** How far in front of its piece's axis a plate stands (design 12.1). */
export const PLATE_FRONT = 2.1

export interface Framing {
  /** The point the camera looks at, in the world. */
  target: { x: number; y: number; z: number }
  /** The box the reader must see, in scene units (design 10.1). */
  box: Size
  /** Around the target; 0 is the front. */
  azimuth: number
  /** From straight above; 1.57 is level. */
  polar: number
  /** 1 for the view of all six pieces, which has its own free area and light, else 0; between on the way. */
  overview: number
}

/**
 * The start of the opening sequence, from the view of all six: how much of its box the camera frames, and how
 * far to the left it looks. From the left the Pawn is the nearest: any closer, and he would leave the window.
 */
const OPENING_VIEW = { share: 0.95, left: 1.5 }

/** A framing whose target is given from the Queen's axis and the middle of one of her open gaps. */
function atQueenGap(
  gap: number,
  { x, y, z }: Framing['target'],
  view: Omit<Framing, 'target' | 'overview'>,
): Framing {
  const place = PLACES.model
  const middle = gapMiddle(SHAPES.model, gap, 1)
  return { ...view, overview: 0, target: { x: place.x + x, y: middle + y, z: place.z + z } }
}

/** The framings of design 10.2. */
export const FRAMINGS = {
  /** A closed piece (x.0): seen a little from the left, at half its height. */
  closed(whole: WholeId): Framing {
    const { x, z, height } = PLACES[whole]
    return {
      target: { x, y: 0.5 * height, z },
      box: { width: 5, height: 1.4 * height },
      azimuth: -0.5,
      polar: 1.6,
      overview: 0,
    }
  },
  /** A station with a plate, in gap `gap`, counted from 0: straight at the plate's middle. */
  plate(whole: WholeId, gap: number): Framing {
    const { x, z } = PLACES[whole]
    return {
      target: { x, y: gapMiddle(SHAPES[whole], gap, 1), z: z + PLATE_FRONT },
      box: { width: 4.07, height: 2.8 },
      azimuth: 0,
      polar: 1.5,
      overview: 0,
    }
  },
  /** Step 3.1: the ribbon of the turn message's tokens, in the Queen's first gap. */
  tokens(): Framing {
    const view = { box: { width: 5.4, height: 3.9 }, azimuth: -0.18, polar: 1.47 }
    return atQueenGap(0, { x: -0.21, y: -0.05, z: 1.18 }, view)
  },
  /** Step 3.2: the three plates of the weights station, in the second gap. */
  weights(): Framing {
    const view = { box: { width: 4.4, height: 2.9 }, azimuth: 0, polar: 1.5 }
    return atQueenGap(1, { x: 0, y: -0.12, z: 1.6 }, view)
  },
  /** Step 3.3: the ribbon of the answer's tokens, in the third gap. */
  writing(): Framing {
    const view = { box: { width: 5.1, height: 3.7 }, azimuth: 0.24, polar: 1.47 }
    return atQueenGap(2, { x: 0.29, y: -0.05, z: 1.17 }, view)
  },
  /** Step 3.4: the same ribbon with the upper half of the Queen. */
  request(): Framing {
    const view = { box: { width: 6.4, height: 4.6 }, azimuth: 0.42, polar: 1.45 }
    return atQueenGap(2, { x: 0, y: 0.9, z: 0 }, view)
  },
  /** Steps 4.4 to 4.7: the Queen and the Knight side by side, both closed. */
  pair(): Framing {
    return {
      target: { x: 0, y: 3.4, z: 0 },
      box: { width: 9.6, height: 8.6 },
      azimuth: 0,
      polar: 1.48,
      overview: 0,
    }
  },
  /** All six pieces side by side, seen a little from above. */
  all(): Framing {
    return {
      target: { x: 0, y: 3.2, z: 0.9 },
      box: { width: 31.4, height: 9.4 },
      azimuth: 0,
      polar: 1.42,
      overview: 1,
    }
  },
  /** The start of the opening sequence: all six pieces, seen from the left (design 15). */
  opening(): Framing {
    const all = FRAMINGS.all()
    const { target, box } = all
    const { share, left } = OPENING_VIEW
    return {
      ...all,
      target: { ...target, x: target.x - left },
      box: { width: share * box.width, height: share * box.height },
      azimuth: -0.4,
      polar: 1.5,
    }
  },
  /** "Look inside": the whole opened piece, seen a little from above. */
  inside(whole: WholeId): Framing {
    const { x, z, height } = PLACES[whole]
    const shape = SHAPES[whole]
    const open = height + sliceLift(shape, shape.cuts.length, 1)
    return {
      target: { x, y: 0.5 * open, z },
      box: { width: 6.4, height: 1.1 * open },
      azimuth: -0.38,
      polar: 1.36,
      overview: 0,
    }
  },
} as const satisfies Readonly<Record<string, (whole: WholeId, gap: number) => Framing>>
