// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// Where the six pieces stand (design 8.1) and the camera's framings (design 10.2): plain numbers,
// tested on their own (design 19.3). Each framing names its target, the box the reader must see and
// the direction to look from; the fit rule turns the box into a distance for the window.
import type { Size } from '../fit.ts'
import type { WholeId } from '../tour.ts'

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

export interface Framing {
  /** The point the camera looks at, in the world. */
  target: { x: number; y: number; z: number }
  /** The box the reader must see, in scene units (design 10.1). */
  box: Size
  /** Around the target; 0 is the front. */
  azimuth: number
  /** From straight above; 1.57 is level. */
  polar: number
}

/** The framings of design 10.2 that are built so far; each later ticket adds its rows. */
export const FRAMINGS = {
  /** A closed piece (x.0): seen a little from the left, at half its height. */
  closed(whole: WholeId): Framing {
    const { x, z, height } = PLACES[whole]
    return {
      target: { x, y: 0.5 * height, z },
      box: { width: 5, height: 1.4 * height },
      azimuth: -0.5,
      polar: 1.6,
    }
  },
} as const satisfies Readonly<Record<string, (whole: WholeId) => Framing>>
