// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The answer written at step 3.3 (design 5, 6.4 and 11.3): how many tokens are on the ribbon at a
// moment, which the page writes along with. Nothing is drawn.
import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { exampleTokens, exampleTurn } from '../facts'
import type { SceneView } from '../sceneContract.ts'
import type { How } from '../tour.ts'
import { SCENE_WORDS } from '../words.ts'
import { LOOKS } from './colours.ts'
import { movementOf } from './movement.ts'
import { QueenStations } from './queenStations.ts'
import { restingOf } from './views.ts'

beforeEach(() => {
  // jsdom draws no canvas: the chips and plates stay blank.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

/** The Queen's stations, shown one view after the other as the scene does it. */
function stationsAt(first: SceneView['step'], mode: SceneView['mode'] = 'step') {
  const shown = { facts: exampleTurn, tokens: exampleTokens, words: SCENE_WORDS }
  const stations = new QueenStations(new THREE.Scene(), shown, LOOKS.dark)
  let view: SceneView | null = null
  function show(next: SceneView, how: How, clock: number): void {
    stations.show(restingOf(next), movementOf(view, next, how), clock)
    view = next
  }
  show({ step: first, mode }, 'jump', 0)
  return { stations, show }
}

const WRITING = { step: 'model-writing', mode: 'step' } as const
/** The first answer of the example turn (design 2). */
const ANSWER = 26

describe('the answer of step 3.3', () => {
  it('is written from 1.3 to 4.7 after Next', () => {
    const { stations, show } = stationsAt('model-weights')

    show(WRITING, 'travel', 0)

    expect(stations.writtenAt(0)).toBe(0)
    expect(stations.writtenAt(1.3)).toBe(0)
    expect(stations.writtenAt(3)).toBe(ANSWER / 2)
    expect(stations.writtenAt(4.7)).toBe(ANSWER)
    expect(stations.ends).toBeCloseTo(4.7, 6)
  })

  it('is all there at once from an address', () => {
    const { stations } = stationsAt('model-writing')

    expect(stations.writtenAt(0)).toBe(ANSWER)
  })

  it('is all there when the reader comes back from step 3.4', () => {
    const { stations, show } = stationsAt('model-request')

    show(WRITING, 'settle', 0)

    expect(stations.writtenAt(0)).toBe(ANSWER)
  })

  it('is complete at once when Next comes while it is written', () => {
    const { stations, show } = stationsAt('model-weights')
    show(WRITING, 'travel', 0)

    show({ step: 'model-request', mode: 'step' }, 'travel', 2)

    expect(stations.writtenAt(2)).toBe(ANSWER)
  })

  it('is complete at once when motion is reduced', () => {
    const { stations, show } = stationsAt('model-weights')
    show(WRITING, 'travel', 0)

    stations.finish()

    expect(stations.writtenAt(0.1)).toBe(ANSWER)
    expect(stations.ends).toBe(-Infinity)
  })

  it('starts from nothing also when the reader looked inside before', () => {
    const { stations, show } = stationsAt('model-weights', 'inside')

    show(WRITING, 'travel', 0)

    for (const clock of [0, 0.2, 0.4, 1.3]) expect(stations.writtenAt(clock)).toBe(0)
    expect(stations.writtenAt(4.7)).toBe(ANSWER)
  })
})
