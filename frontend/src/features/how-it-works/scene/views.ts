// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// What the picture shows at rest in each view (design 6.4, 9 and 10.2): plain data, so that one place
// says it for the camera, the pieces, the stations, their labels and the point.
import type { SceneView, StationId } from '../sceneContract.ts'
import { stepAt, stepIndex, type Colour, type StepId, type WholeId } from '../tour.ts'
import { channelInto, type ChannelId } from './channelWays.ts'
import { FRAMINGS, type Framing } from './framings.ts'
import { SHAPES } from './profiles.ts'
import { gapOf, STATIONS_OF } from './stations.ts'

/** Where the point can be: at the entry gate, at a station, whose work it then is, or above the crown. */
export type PointStop = 'gate' | StationId | 'crown'

export interface Resting {
  /** The one piece that is drawn. */
  whole: WholeId
  /** Whether its slices stand apart. */
  open: boolean
  framing: Framing
  /** The channel the point came through, which shows only at a closed piece (design 9). */
  channel: ChannelId | null
  /** The stations whose work shows in its gaps. */
  stations: readonly StationId[]
  /** Whether the hollow chip of the stop sequence stands at the end of the answer (step 3.4). */
  stopped: boolean
  /** The colour of the step, which the light in the gaps and the point take (design 8.3, 11.1). */
  colour: Colour
  /** Where the point is; `null` at a piece that is not built. "Look inside" leaves it in its place. */
  point: PointStop | null
}

/** The steps at a station, with their framings. Every other step so far shows its piece closed. */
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
}

export function restingOf({ step, mode }: SceneView): Resting {
  const { whole, colour } = stepAt(stepIndex(step) ?? 0)
  const always = {
    whole,
    colour,
    stopped: step === 'model-request',
    point: pointStopOf(step, whole),
  }
  if (mode === 'inside') {
    const stations = STATIONS_OF[whole] ?? []
    return { ...always, open: true, framing: FRAMINGS.inside(whole), channel: null, stations }
  }
  const at = AT_STATIONS[step]
  if (at === undefined)
    return {
      ...always,
      open: false,
      framing: FRAMINGS.closed(whole),
      channel: channelInto(whole),
      stations: [],
    }
  const framing = FRAMINGS[at.framing](whole, gapOf(whole, at.station))
  return { ...always, open: true, framing, channel: null, stations: [at.station] }
}

function pointStopOf(step: StepId, whole: WholeId): PointStop | null {
  if (SHAPES[whole] === undefined) return null
  // The answer is written: the point has left the station and waits to go on (design 6.4).
  if (step === 'model-request') return 'crown'
  return AT_STATIONS[step]?.station ?? 'gate'
}
