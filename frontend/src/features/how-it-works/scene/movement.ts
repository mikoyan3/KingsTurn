// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The movements between two views and their times (design 11.3), in one table: the camera, the
// pieces, the stations and the point each read their own columns.
import type { QueenStationId, SceneView } from '../sceneContract.ts'
import type { How } from '../tour.ts'
import { AT_ONCE, type Span } from './motion.ts'
import { restingOf } from './views.ts'

export type Movement =
  /** At once: an address, Reset, reduced motion. */
  | 'jump'
  /** The opening sequence, from all six pieces to the first step (design 15). */
  | 'opening'
  /** Previous and the map: to the final state, without travel. */
  | 'settle'
  /** To the view of all six pieces, and from there to a step. */
  | 'show-all'
  | 'leave-all'
  /** "Look inside", and back. */
  | 'look-inside'
  | 'close-piece'
  /** Next from a closed piece to its first station. */
  | 'open'
  /** Next from one station to the next. */
  | 'station'
  /** Next from step 3.3 to 3.4, at the same station. */
  | 'request'
  /** Next from the last station to the next piece. */
  | 'next-piece'
  /** Next to the pair of the round trip: from the Knight's last station, or from inside him. */
  | 'to-pair'
  /** Next within the round trip, where both pieces stay closed. */
  | 'round-trip'
  /** Next from the pair to the Rook: the Knight is closed already. */
  | 'from-pair'

/** Which movement leads from the view the picture was heading to, if any, to the next one. */
export function movementOf(from: SceneView | null, to: SceneView, how: How): Movement {
  if (from === null) return 'jump'
  switch (how) {
    case 'jump':
      return 'jump'
    case 'settle':
      if (from.mode !== to.mode) {
        if (to.mode === 'all') return 'show-all'
        if (from.mode === 'all') return 'leave-all'
      }
      if (from.step !== to.step || from.mode === to.mode) return 'settle'
      return to.mode === 'inside' ? 'look-inside' : 'close-piece'
    case 'travel':
      return travelOf(from, to)
  }
}

/** Which movement the reader's Next is. */
function travelOf(from: SceneView, to: SceneView): Movement {
  const before = restingOf(from)
  const after = restingOf(to)
  if (before.whole !== after.whole)
    return before.shot === 'pair' && !before.open ? 'from-pair' : 'next-piece'
  if (after.shot === 'pair')
    return before.shot === 'pair' && !before.open ? 'round-trip' : 'to-pair'
  if (to.step === 'model-request') return 'request'
  return after.open && !before.open ? 'open' : 'station'
}

/** What moves in a movement, and when. */
export interface Times {
  camera: Span
  /** Its height and distance, where they go ahead of its way to the side. */
  cameraHeight?: Span
  /** The slices move apart or together. */
  slices: Span
  /** A piece fades in or out. */
  pieceIn: Span
  pieceOut: Span
  /** The label of a closed piece comes or goes, besides fading with its piece. */
  labelIn: Span
  labelOut: Span
  /** A channel fades in or out. */
  channelIn: Span
  channelOut: Span
  /** The first part of the channel the point came through fades away, but for the round trip's. */
  channelStartOut: Span
  /** A station fades in or out. */
  stationIn: Span
  stationOut: Span
  /** The hollow chip of step 3.4 comes or goes. */
  stopChip: Span
  /** The light in the gaps and the point take the colour of the step. */
  colour: Span
  /** The point travels to its next stop, or up to the top on its way to another piece. */
  point: Span
  /** It goes on from there through the channel, or `null` where it stays in its piece. */
  crossing: Span | null
  /** The point fades in, or out. */
  pointIn: Span
  pointOut: Span
}

/** Pieces come and go in 0.6 s, stations and channels in 0.4 s (design 9). */
const PIECE_FADE = 0.6
const STATION_FADE = 0.4
const CHANNEL_FADE = 0.4
/** An open piece closes on the way to the next one. */
const CLOSING: Span = { delay: 0, duration: 1.6 }
/** The point goes up to the top of the old piece. */
const TO_THE_TOP: Span = { delay: 0.4, duration: 0.9 }
const AT_THE_TOP = TO_THE_TOP.delay + TO_THE_TOP.duration
/** The camera sets off to the side. */
const FLIES_FROM = 0.8
/**
 * The old piece goes, and what is at rest comes: the point is at the gate of the next piece, or a tenth of a
 * second before it on the longer way from the pair.
 */
const ARRIVED = 3.4
/** The camera's way to the side is over when the old piece is gone. */
const FLIGHT_ACROSS: Span = { delay: FLIES_FROM, duration: ARRIVED + PIECE_FADE - FLIES_FROM }
/** From the view of all six to a step: the camera’s way, and the point’s coming at its gate. */
const LEAVING = 2.6
const POINT_AT_GATE = 0.8
/** In the opening sequence: the camera's flight down to the Pawn, in whose last second all but him goes. */
const OPENING_FLIGHT: Span = { delay: 4.4, duration: 3.6 }
const OPENING_ARRIVED = OPENING_FLIGHT.delay + OPENING_FLIGHT.duration
/** Without travel the point goes out where it is and comes back where it belongs. */
const POINT_FADE = 0.4

/** A piece that comes while the view settles is there by 1.4, one that goes starts at once. */
const SETTLING = {
  pieceIn: { delay: 0.8, duration: PIECE_FADE },
  pieceOut: { delay: 0, duration: PIECE_FADE },
  // The label comes with its piece, and goes with it or as it opens.
  labelIn: { delay: 0.8, duration: PIECE_FADE },
  labelOut: { delay: PIECE_FADE, duration: 0 },
  channelIn: { delay: 1, duration: CHANNEL_FADE },
  channelOut: { delay: 0, duration: CHANNEL_FADE },
  channelStartOut: AT_ONCE,
  stationOut: { delay: 0, duration: STATION_FADE },
  stopChip: { delay: 0, duration: 0.5 },
  colour: { delay: 0, duration: 0.9 },
  point: AT_ONCE,
  crossing: null,
  pointIn: { delay: 1, duration: POINT_FADE },
  pointOut: { delay: 0, duration: POINT_FADE },
}

const TRAVELLING = {
  pieceIn: { delay: 1, duration: PIECE_FADE },
  pieceOut: { delay: ARRIVED, duration: PIECE_FADE },
  // On the way from one piece to the next there are no labels (design 9).
  labelIn: { delay: ARRIVED, duration: PIECE_FADE },
  // It goes as its piece opens.
  labelOut: { delay: PIECE_FADE, duration: 0 },
  // The old piece is as good as closed by then: the channel starts at its top.
  channelIn: { delay: 1.2, duration: CHANNEL_FADE },
  channelOut: { delay: 0, duration: CHANNEL_FADE },
  channelStartOut: { delay: ARRIVED, duration: PIECE_FADE },
  slices: { delay: 0, duration: 2 },
  stationIn: { delay: 1.3, duration: STATION_FADE },
  stationOut: { delay: 0, duration: STATION_FADE },
  stopChip: { delay: 0.2, duration: 1 },
  colour: { delay: 0.3, duration: 0.9 },
  point: { delay: 0.2, duration: 1.2 },
  crossing: null,
  // It comes with the piece it waits at.
  pointIn: { delay: 1, duration: PIECE_FADE },
  pointOut: { delay: 0, duration: POINT_FADE },
}

/** To another piece, whatever the camera does: the old one closes, and the point goes up to its top. */
const CROSSING = {
  ...TRAVELLING,
  slices: CLOSING,
  stationOut: { delay: 0, duration: 0.5 },
  point: TO_THE_TOP,
  crossing: { delay: AT_THE_TOP, duration: ARRIVED - AT_THE_TOP },
}

export const TIMES: Readonly<Record<Movement, Times>> = {
  jump: {
    camera: AT_ONCE,
    slices: AT_ONCE,
    pieceIn: AT_ONCE,
    pieceOut: AT_ONCE,
    labelIn: AT_ONCE,
    labelOut: AT_ONCE,
    channelIn: AT_ONCE,
    channelOut: AT_ONCE,
    channelStartOut: AT_ONCE,
    stationIn: AT_ONCE,
    stationOut: AT_ONCE,
    stopChip: AT_ONCE,
    colour: AT_ONCE,
    point: AT_ONCE,
    crossing: null,
    pointIn: AT_ONCE,
    pointOut: AT_ONCE,
  },
  // Its times count from its start (design 15). When its channels come is said by `Channels.lightUp`; what it
  // does not name is as for Previous, and nothing it shows uses that.
  opening: {
    ...SETTLING,
    camera: OPENING_FLIGHT,
    slices: AT_ONCE,
    pieceOut: { delay: OPENING_ARRIVED - 1, duration: 1 },
    channelOut: { delay: OPENING_ARRIVED - 1, duration: 1 },
    // Once the others are gone: the Bishop stands where it comes.
    labelIn: { delay: OPENING_ARRIVED, duration: PIECE_FADE },
    stationIn: AT_ONCE,
    pointIn: { delay: OPENING_ARRIVED - 1, duration: POINT_AT_GATE },
    pointOut: AT_ONCE,
    colour: AT_ONCE,
  },
  settle: {
    ...SETTLING,
    camera: { delay: 0, duration: 2 },
    slices: { delay: 0, duration: 1.4 },
    stationIn: { delay: 1, duration: STATION_FADE },
  },
  'show-all': {
    ...SETTLING,
    camera: { delay: 0, duration: 3 },
    slices: CLOSING,
    pieceIn: { delay: 0, duration: PIECE_FADE },
    // The piece is as good as closed by then: a channel starts at its top.
    channelIn: { delay: 1.2, duration: CHANNEL_FADE },
    // Under the feet, once these are where they stay.
    labelIn: { delay: 2.4, duration: PIECE_FADE },
    // No station comes in this view.
    stationIn: AT_ONCE,
  },
  'leave-all': {
    ...SETTLING,
    camera: { delay: 0, duration: LEAVING },
    slices: { delay: 0, duration: 2 },
    pieceOut: { delay: LEAVING - PIECE_FADE, duration: PIECE_FADE },
    labelIn: { delay: LEAVING - PIECE_FADE, duration: PIECE_FADE },
    // With the key press, because the piece may open: they start at its top.
    channelOut: { delay: 0, duration: CHANNEL_FADE },
    // The one that stays loses its first part as the piece it comes from goes.
    channelIn: { delay: LEAVING - CHANNEL_FADE, duration: CHANNEL_FADE },
    stationIn: { delay: LEAVING - STATION_FADE, duration: STATION_FADE },
    pointIn: { delay: LEAVING - POINT_AT_GATE, duration: POINT_AT_GATE },
  },
  'look-inside': {
    ...SETTLING,
    camera: { delay: 0, duration: 2.6 },
    slices: { delay: 0, duration: 2 },
    stationIn: { delay: 1.6, duration: STATION_FADE },
  },
  'close-piece': {
    ...SETTLING,
    camera: { delay: 0, duration: 2.4 },
    slices: { delay: 0, duration: 1.8 },
    stationIn: { delay: 1.4, duration: STATION_FADE },
  },
  open: {
    ...TRAVELLING,
    camera: { delay: 0, duration: 2.8 },
    stationIn: { delay: 2, duration: STATION_FADE },
    point: { delay: 0.5, duration: 1.6 },
  },
  station: { ...TRAVELLING, camera: { delay: 0, duration: 2.3 } },
  request: {
    ...TRAVELLING,
    camera: { delay: 0, duration: 2.4 },
    point: { delay: 0.9, duration: 1.8 },
  },
  'next-piece': {
    ...CROSSING,
    camera: FLIGHT_ACROSS,
    // The top of the old piece comes down with its slices, up to 8 units: the camera goes along, or the
    // reader would look at an empty sky.
    cameraHeight: CLOSING,
    // Only on the way to the King does it change: in the channel, because the point stays orange through
    // the whole Rook.
    colour: { delay: AT_THE_TOP, duration: 0.9 },
  },
  'to-pair': {
    ...CROSSING,
    camera: { delay: 0.4, duration: 2.4 },
    pieceIn: { delay: 0.6, duration: PIECE_FADE },
    // Only from inside the Knight, at step 4.5, does it change: in him, on the point's way up.
    colour: { delay: 0.8, duration: 0.3 },
  },
  'round-trip': {
    ...TRAVELLING,
    // It stays where it is, and only straightens after a drag.
    camera: { delay: 0, duration: 2.3 },
    point: { delay: 0.2, duration: 1.4 },
    crossing: { delay: 1.6, duration: 2 },
    // Out of sight inside the piece, when what is left of its trail at the gate is faint.
    colour: { delay: 1.05, duration: 0.15 },
  },
  'from-pair': {
    ...TRAVELLING,
    camera: FLIGHT_ACROSS,
    crossing: { delay: 1.4, duration: 2.1 },
  },
}

/** The Queen's own animations on the way to their station: the prototype's times (design 11.3). */
export const STATION_WORK: Readonly<Record<QueenStationId, Span>> = {
  tokens: { delay: 2, duration: 1.8 },
  weights: { delay: 1.1, duration: 2.8 },
  writing: { delay: 1.3, duration: 3.4 },
}

/** A plate's parts begin so long after the plate itself begins to fade in (design 11.3). */
const PARTS_AFTER_PLATE = 0.2

/** When the parts of a plate appear, which take `duration` in all. */
export function plateWork(movement: Movement, duration: number): Span {
  return { delay: TIMES[movement].stationIn.delay + PARTS_AFTER_PLATE, duration }
}

/** Whether Next, or a view shown at once, first finishes what is still moving (design 5, 11.4). */
export function finishesFirst(movement: Movement): boolean {
  return movement === 'jump' || travels(movement)
}

/** Whether the movement is the reader's Next, on which a new station plays its work. */
export function travels(movement: Movement): boolean {
  switch (movement) {
    case 'open':
    case 'station':
    case 'request':
    case 'next-piece':
    case 'to-pair':
    case 'round-trip':
    case 'from-pair':
      return true
    case 'jump':
    case 'opening':
    case 'settle':
    case 'show-all':
    case 'leave-all':
    case 'look-inside':
    case 'close-piece':
      return false
  }
}
