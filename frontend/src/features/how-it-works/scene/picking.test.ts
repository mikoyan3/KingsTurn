// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// Which card a click on the closed Queen opens (design 7.2, #299), as the camera of step 3.0 sees her
// at 1440 × 900. The places in the window are read off the picture of that step.
import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FIELD_OF_VIEW, freeArea } from '../fit.ts'
import { BuiltPieces } from './builtPieces.ts'
import { CameraFlight } from './cameraFlight.ts'
import { LOOKS } from './colours.ts'
import { FRAMINGS } from './framings.ts'
import { LightPoint } from './lightPoint.ts'
import { partAt, type WindowPlace } from './picking.ts'
import { PointWay } from './pointWay.ts'
import { restingOf } from './views.ts'

const WINDOW = { width: 1440, height: 900 }
const POINT = { x: 798, y: 680 }
const GATE = { x: 822, y: 677 }

beforeEach(() => {
  // jsdom draws no canvas: the textures stay blank.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

/** The picture of a step as it is first drawn, seen by the camera of step 3.0. */
function picture(step: 'model-arrive' | 'setup-prompt') {
  const scene = new THREE.Scene()
  const pieces = new BuiltPieces(scene, { gameOverAt: 0, quality: 'full' })
  const point = new LightPoint(scene, LOOKS.dark, 1)
  const way = new PointWay()
  const resting = restingOf({ step, mode: 'step' })
  pieces.show(resting, 'jump', 0)
  way.show(resting, 'jump', 0)
  pieces.draw(0)
  point.draw({
    trail: way.trailAt(0, () => 0),
    presence: way.presenceAt(0),
    colour: pieces.stepColour,
    clock: 0,
    reducedMotion: true,
  })
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, WINDOW.width / WINDOW.height)
  new CameraFlight(FRAMINGS.closed('model')).place(camera, {
    size: WINDOW,
    free: freeArea(WINDOW, false),
    clock: 0,
    reducedMotion: true,
  })
  scene.updateMatrixWorld()
  const parts = new Map([...pieces.parts, [point.hit, 'point'] as const])
  return (place: WindowPlace) => partAt(parts, place, { camera, size: WINDOW })
}

describe('the part under a click', () => {
  it.each([
    ['her body', { x: 944, y: 427 }, 'model'],
    ['her gate', GATE, 'channel'],
    ['the exit on her crown', { x: 944, y: 165 }, 'channel'],
    ['the point', POINT, 'point'],
    ['the sky', { x: 600, y: 200 }, null],
  ] as const)('is the nearest one: %s', (_, place, card) => {
    expect(picture('model-arrive')(place)).toBe(card)
  })

  it('is none where the Queen and the point are not shown', () => {
    const at = picture('setup-prompt')

    expect(at({ x: 944, y: 427 })).toBeNull()
    expect(at(POINT)).toBeNull()
  })
})
