// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// What the picture shows at rest in each view (design 6.4, 9 and 10.2): plain data, so that one place
// says it for the camera, the pieces, the stations and their labels.
import { STATION_IDS, type SceneView, type StationId } from '../sceneContract.ts'
import { stepAt, stepIndex, type Colour, type StepId, type WholeId } from '../tour.ts'
import { FRAMINGS, type Framing } from './framings.ts'

export interface Resting {
  /** The one piece that is drawn. */
  whole: WholeId
  /** Whether its slices stand apart. */
  open: boolean
  framing: Framing
  /** The stations whose work shows in its gaps. */
  stations: readonly StationId[]
  /** Whether the hollow chip of the stop sequence stands at the end of the answer (step 3.4). */
  stopped: boolean
  /** The colour of the step, which the light in the gaps takes (design 8.3). */
  colour: Colour
}

/** The steps at a station, with their framings. Every other step so far shows its piece closed. */
const AT_STATIONS: Partial<
  Readonly<Record<StepId, { station: StationId; framing: keyof typeof FRAMINGS }>>
> = {
  'model-tokens': { station: 'tokens', framing: 'tokens' },
  'model-weights': { station: 'weights', framing: 'weights' },
  'model-writing': { station: 'writing', framing: 'writing' },
  'model-request': { station: 'writing', framing: 'request' },
}

export function restingOf({ step, mode }: SceneView): Resting {
  const { whole, colour } = stepAt(stepIndex(step) ?? 0)
  const always = { whole, colour, stopped: step === 'model-request' }
  if (mode === 'inside') {
    const stations = whole === 'model' ? STATION_IDS : []
    return { ...always, open: true, framing: FRAMINGS.inside(whole), stations }
  }
  const at = AT_STATIONS[step]
  if (at === undefined)
    return { ...always, open: false, framing: FRAMINGS.closed(whole), stations: [] }
  return { ...always, open: true, framing: FRAMINGS[at.framing](whole), stations: [at.station] }
}
