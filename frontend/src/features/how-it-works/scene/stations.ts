// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The stations of each piece (design 6, 12): the work in its gaps, from the bottom up.
import { QUEEN_STATION_IDS, type StationId } from '../sceneContract.ts'
import { WHOLE_IDS, type WholeId } from '../tour.ts'
import { gapMiddle, SHAPES } from './profiles.ts'

export const STATIONS_OF: Readonly<Record<WholeId, readonly StationId[]>> = {
  position: ['board', 'fen', 'message'],
  setup: ['instructions', 'asking', 'toolsOffered', 'prompt'],
  model: QUEEN_STATION_IDS,
  tools: ['readable', 'which', 'facts'],
  rules: ['legal', 'refused', 'moves', 'recorded'],
  referee: ['positions', 'costs', 'accuracy'],
}

/** The piece a station stands in. */
export function wholeOf(station: StationId): WholeId {
  const whole = WHOLE_IDS.find((id) => STATIONS_OF[id].includes(station))
  if (whole === undefined)
    throw new RangeError(`STATIONS_OF does not list the station "${station}"`)
  return whole
}

/** The gap of a piece that a station stands in, counted from 0. */
export function gapOf(whole: WholeId, station: StationId): number {
  const gap = STATIONS_OF[whole].indexOf(station)
  if (gap === -1)
    throw new RangeError(`STATIONS_OF.${whole} does not list the station "${station}"`)
  return gap
}

/** The height of the middle of a station's gap, in the world, while its piece is `openness` open. */
export function stationHeight(whole: WholeId, station: StationId, openness: number): number {
  return gapMiddle(SHAPES[whole], gapOf(whole, station), openness)
}
