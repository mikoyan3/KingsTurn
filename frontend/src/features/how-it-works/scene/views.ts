// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// What the picture shows at rest in each view (design 6.4, 9 and 10.2): plain data, so that one place
// says it for the camera, the pieces, the stations, their labels and the point.
import type { SceneView, StationId } from '../sceneContract.ts'
import { stepAt, stepIndex, type Colour, type StepId, type WholeId } from '../tour.ts'
import { channelInto, CHANNELS, type ChannelId } from './channelWays.ts'
import { FRAMINGS, PLACES, type Framing } from './framings.ts'
import { SHAPES } from './profiles.ts'
import { gapOf, STATIONS_OF } from './stations.ts'

/** Where the point can be: at the entry gate, at a station, whose work it then is, or above the crown. */
export type PointStop = 'gate' | StationId | 'crown'

export interface Resting {
  /** The one piece that is drawn, or `null` for the empty space. */
  whole: WholeId | null
  /** Whether its slices stand apart. */
  open: boolean
  framing: Framing
  /** What the camera's height goes to first on the way here through the channel, or `null` for nothing. */
  over: Framing | null
  /** The channel the point came through, which shows only at a closed piece (design 9). */
  channel: ChannelId | null
  /** The stations whose work shows in its gaps. */
  stations: readonly StationId[]
  /** Whether the hollow chip of the stop sequence stands at the end of the answer (step 3.4). */
  stopped: boolean
  /** The colour of the step, which the light in the gaps and the point take (design 8.3, 11.1). */
  colour: Colour
  /** Where the point is; `null` where the picture is not built. "Look inside" leaves it in its place. */
  point: PointStop | null
}

/** The steps at a station, with their framings. Every other step shows its piece closed, or nothing. */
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
}

/** The steps of the round trip between the Queen and the Knight, whose picture is not built yet (#303). */
const EMPTY_STEPS: ReadonlySet<StepId> = new Set<StepId>([
  'tools-answer',
  'tools-again',
  'tools-try',
  'tools-decision',
])

export function restingOf({ step, mode }: SceneView): Resting {
  const { whole, colour } = stepAt(stepIndex(step) ?? 0)
  const always = {
    whole,
    colour,
    stopped: step === 'model-request',
    over: null,
    point: pointStopOf(step, whole),
  }
  if (mode === 'inside') {
    const stations = STATIONS_OF[whole] ?? []
    return { ...always, open: true, framing: FRAMINGS.inside(whole), channel: null, stations }
  }
  if (EMPTY_STEPS.has(step))
    return {
      ...always,
      whole: null,
      open: false,
      framing: FRAMINGS.closed(whole),
      channel: null,
      stations: [],
    }
  const at = AT_STATIONS[step]
  if (at === undefined)
    return {
      ...always,
      open: false,
      framing: FRAMINGS.closed(whole),
      over: overOf(whole),
      channel: channelInto(whole),
      stations: [],
    }
  const framing = FRAMINGS[at.framing](whole, gapOf(whole, at.station))
  return { ...always, open: true, framing, channel: null, stations: [at.station] }
}

function pointStopOf(step: StepId, whole: WholeId): PointStop | null {
  if (SHAPES[whole] === undefined || EMPTY_STEPS.has(step)) return null
  // The answer is written: the point has left the station and waits to go on (design 6.4).
  if (step === 'model-request') return 'crown'
  return AT_STATIONS[step]?.station ?? 'gate'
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
