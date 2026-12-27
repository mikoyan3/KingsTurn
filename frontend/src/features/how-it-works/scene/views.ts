// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// What the picture shows at rest in each view (design 6.4, 9 and 10.2): plain data, so that one place
// says it for the camera, the pieces, the stations, their labels and the point.
import type { SceneView, StationId } from '../sceneContract.ts'
import {
  isRoundTrip,
  ROUND_TRIP_PIECES,
  stepAt,
  stepIndex,
  type Colour,
  type Step,
  type StepId,
  type WholeId,
} from '../tour.ts'
import { channelInto, CHANNELS, type ChannelId } from './channelWays.ts'
import { FRAMINGS, PLACES, type Framing } from './framings.ts'
import { SHAPES, type Direction } from './profiles.ts'
import { gapOf, STATIONS_OF } from './stations.ts'

/** Where the point can be: at the entry gate, at a station, whose work it then is, or above the crown. */
export type PointStop = 'gate' | StationId | 'crown'

/** Where the point rests: at which piece, where there, and what the gate faces that it came in by. */
export interface PointPlace {
  whole: WholeId
  stop: PointStop
  entry: WholeId | Direction
}

export interface Resting {
  /** The piece the step belongs to. */
  whole: WholeId
  /** The pieces that are drawn: this one, or the pair of the round trip. */
  pieces: readonly WholeId[]
  /** Whether the piece's slices stand apart. The pair is always closed. */
  open: boolean
  framing: Framing
  /** What the camera's height goes to first on the way here through the channel, or `null` for nothing. */
  over: Framing | null
  /** The channel the point comes through on Next to this step, or `null` when it stays in its piece. */
  through: ChannelId | null
  /** The channels that show: at a closed piece the one the point came through, at the pair both (design 9). */
  channels: readonly ChannelId[]
  /**
   * Whether this step is part of the round trip (design 4.5, 7.2, 9): its channels are whole and open
   * the card "loop", and its labels stand under the feet.
   */
  roundTrip: boolean
  /** The stations whose work shows in its gaps. */
  stations: readonly StationId[]
  /** Whether the hollow chip of the stop sequence stands at the end of the answer (step 3.4). */
  stopped: boolean
  /** The colour of the step, which the light in the gaps and the point take (design 8.3, 11.1). */
  colour: Colour
  /** Whether the game is over, so that the King is awake: at rest from step 6.0 on (design 9). */
  isRefereeAwake: boolean
  /**
   * Where the point is; `null` where its piece is not drawn. "Look inside" leaves it in its place, but
   * at the Queen's gate it goes with her while the reader looks inside the Knight.
   */
  point: PointPlace | null
}

/** The steps at a station, with their framings. Every other step shows closed pieces. */
const AT_STATIONS: Partial<
  Readonly<Record<StepId, { station: StationId; framing: keyof typeof FRAMINGS }>>
> = {
  'position-board': { station: 'board', framing: 'plate' },
  'position-fen': { station: 'fen', framing: 'plate' },
  'position-message': { station: 'message', framing: 'plate' },
  'setup-instructions': { station: 'instructions', framing: 'plate' },
  'setup-asking': { station: 'asking', framing: 'plate' },
  'setup-tools': { station: 'toolsOffered', framing: 'plate' },
  'setup-prompt': { station: 'prompt', framing: 'plate' },
  'model-tokens': { station: 'tokens', framing: 'tokens' },
  'model-weights': { station: 'weights', framing: 'weights' },
  'model-writing': { station: 'writing', framing: 'writing' },
  'model-request': { station: 'writing', framing: 'request' },
  'tools-readable': { station: 'readable', framing: 'plate' },
  'tools-which': { station: 'which', framing: 'plate' },
  'tools-facts': { station: 'facts', framing: 'plate' },
  'rules-legal': { station: 'legal', framing: 'plate' },
  'rules-refused': { station: 'refused', framing: 'plate' },
  'rules-moves': { station: 'moves', framing: 'plate' },
  'rules-recorded': { station: 'recorded', framing: 'plate' },
  'referee-positions': { station: 'positions', framing: 'plate' },
  'referee-costs': { station: 'costs', framing: 'plate' },
  'referee-accuracy': { station: 'accuracy', framing: 'plate' },
}

export function restingOf({ step: id, mode }: SceneView): Resting {
  const step = stepAt(stepIndex(id) ?? 0)
  const { whole, colour } = step
  const inside = mode === 'inside'
  const roundTrip = isRoundTrip(step)
  const at = AT_STATIONS[id]
  const isClosed = !inside && at === undefined
  const through = at === undefined ? throughOf(step) : null
  const pieces = roundTrip && !inside ? ROUND_TRIP_PIECES : [whole]
  const point = pointPlaceOf(step, through)
  return {
    whole,
    pieces,
    open: !isClosed,
    ...framingOf(step, { inside }),
    through,
    channels: isClosed ? channelsOf(step) : [],
    roundTrip,
    stations: inside ? STATIONS_OF[whole] : at === undefined ? [] : [at.station],
    stopped: id === 'model-request',
    colour,
    isRefereeAwake: whole === 'referee',
    point: pieces.includes(point.whole) ? point : null,
  }
}

/** The channel by which the point comes to a step without a station, or `null` where the story begins. */
function throughOf(step: Step): ChannelId | null {
  if (!isRoundTrip(step)) return channelInto(step.whole)
  // What the model wrote goes to the tools, and their answer back to the model (design 6.5).
  return step.colour === 'orange' ? 'model-tools' : 'tools-model'
}

/** The channels at a closed piece, or at the pair. */
function channelsOf(step: Step): readonly ChannelId[] {
  if (isRoundTrip(step)) return ['model-tools', 'tools-model']
  const channel = channelInto(step.whole)
  return channel === null ? [] : [channel]
}

function framingOf(step: Step, { inside }: { inside: boolean }): Pick<Resting, 'framing' | 'over'> {
  const { whole } = step
  if (inside) return { framing: FRAMINGS.inside(whole), over: null }
  const at = AT_STATIONS[step.id]
  if (at !== undefined)
    return { framing: FRAMINGS[at.framing](whole, gapOf(whole, at.station)), over: null }
  if (isRoundTrip(step)) return { framing: FRAMINGS.pair(), over: null }
  return { framing: FRAMINGS.closed(whole), over: overOf(whole) }
}

/** Where the point is at a step. */
function pointPlaceOf({ id, whole }: Step, through: ChannelId | null): PointPlace {
  const [first] = SHAPES[whole].entriesFrom
  // The answer is written: the point has left the station and waits to go on (design 6.4).
  if (id === 'model-request') return { whole, stop: 'crown', entry: first }
  const at = AT_STATIONS[id]
  if (at !== undefined) return { whole, stop: at.station, entry: first }
  if (through === null) return { whole, stop: 'gate', entry: first }
  return { whole: CHANNELS[through].to, stop: 'gate', entry: CHANNELS[through].from }
}

/**
 * A channel rises over the taller of its two pieces (design 8.4). When that is the one it comes from, the
 * camera frames it until the point is on its way down, or the point would leave the window.
 */
function overOf(whole: WholeId): Framing | null {
  const channel = channelInto(whole)
  if (channel === null) return null
  const { from } = CHANNELS[channel]
  return PLACES[from].height > PLACES[whole].height ? FRAMINGS.closed(from) : null
}
