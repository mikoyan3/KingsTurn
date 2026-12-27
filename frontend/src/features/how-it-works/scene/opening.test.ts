// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The opening sequence (design 15, 18, #307): what comes when, and that nothing flashes. The parts are shown
// as the scene shows them; how it looks is judged by eye.
import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { freeArea } from '../fit.ts'
import type { SceneView } from '../sceneContract.ts'
import { WHOLE_IDS, type WholeId } from '../tour.ts'
import { BuiltPieces } from './builtPieces.ts'
import { CameraFlight } from './cameraFlight.ts'
import { Channels } from './channels.ts'
import { LOOKS } from './colours.ts'
import { FRAMINGS } from './framings.ts'
import { openingGlow, openingPhase, openingStart } from './opening.ts'
import { PointWay } from './pointWay.ts'
import { restingOf } from './views.ts'

beforeEach(() => {
  // jsdom draws no canvas: the pieces' textures stay blank.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

const FIRST: SceneView = { step: 'position-start', mode: 'step' }
const OTHERS = WHOLE_IDS.filter((whole) => whole !== 'position')
/** When the first seam of each piece begins to light up, from design 15. */
const LIT_FROM: readonly (readonly [WholeId, number])[] = [
  ['position', 3.2],
  ['setup', 3.42],
  ['model', 3.64],
  ['tools', 3.86],
  ['rules', 4.08],
]

/** The pieces as the opening sequence shows them from second 0. */
function openedPieces(): BuiltPieces {
  const pieces = new BuiltPieces(new THREE.Scene(), { gameOverAt: 0, quality: 'full' })
  pieces.show(restingOf({ ...FIRST, mode: 'all' }), 'jump', 0)
  pieces.show(restingOf(FIRST), 'opening', 0)
  pieces.lightUp(0)
  return pieces
}

describe('the phases of the opening sequence', () => {
  it.each([
    [0, 'title'],
    [2.2, 'title'],
    [2.4, 'picture'],
    [7.1, 'picture'],
    [7.3, 'arrival'],
    [8.5, 'arrival'],
    [8.6, null],
  ])('at %s s are %s', (seconds, phase) => {
    expect(openingPhase(seconds)).toBe(phase)
  })
})

describe('the start of the opening sequence', () => {
  it('counts the time the title was on screen while the scene was made', () => {
    expect(openingStart(5, 0)).toBe(5)
    expect(openingStart(5, 0.8)).toBeCloseTo(4.2, 6)
  })

  it('leaves the title half a second more, however long the scene took', () => {
    const start = openingStart(5, 30)

    expect(openingPhase(5.4 - start)).toBe('title')
    expect(openingPhase(5.6 - start)).toBe('picture')
  })
})

describe('the pieces in the opening sequence', () => {
  it('are all there until the camera arrives, then only the Pawn is', () => {
    const pieces = openedPieces()

    for (const whole of WHOLE_IDS) expect(pieces.opacityOf(whole, 7)).toBe(1)
    for (const whole of OTHERS) expect(pieces.opacityOf(whole, 8)).toBeCloseTo(0, 6)
    expect(pieces.opacityOf('position', 8)).toBe(1)
  })

  it('have no label until only the Pawn is left', () => {
    const pieces = openedPieces()

    for (const whole of WHOLE_IDS) expect(pieces.labelOpacityOf(whole, 8)).toBe(0)
    expect(pieces.labelOpacityOf('position', 8.6)).toBeCloseTo(1, 6)
  })

  it.each(LIT_FROM)('light up one after another: the %s from %s s, in 0.6', (whole, from) => {
    const pieces = openedPieces()

    expect(pieces.litnessOf(whole, 0)).toBe(0)
    expect(pieces.litnessOf(whole, from)).toBeCloseTo(0, 6)
    expect(pieces.litnessOf(whole, from + 0.3)).toBeCloseTo(0.5, 6)
    expect(pieces.litnessOf(whole, from + 0.6)).toBeCloseTo(1, 6)
  })

  it('never grow darker once they light up, so nothing flashes (design 18)', () => {
    const pieces = openedPieces()

    for (const [whole] of LIT_FROM) {
      const lit = Array.from({ length: 861 }, (_, i) => pieces.litnessOf(whole, i / 100))
      expect(lit).toEqual(lit.toSorted((one, other) => one - other))
    }
  })

  it('leave the King dark, his gate too, until he is gone', () => {
    const pieces = openedPieces()

    for (const clock of [0, 4.9, 7.9]) expect(pieces.litnessOf('referee', clock)).toBe(0)
    expect(pieces.litnessOf('referee', 8.1)).toBe(1)
  })

  it('are as on the first step at once when it is skipped', () => {
    const pieces = openedPieces()

    pieces.finish()

    expect(WHOLE_IDS.filter((whole) => pieces.opacityOf(whole, 1) > 0)).toEqual(['position'])
    expect(pieces.litnessOf('position', 1)).toBe(1)
    expect(pieces.labelOpacityOf('position', 1)).toBe(1)
  })
})

describe('the glow in the opening sequence', () => {
  it('stays off until the camera is near, because thin seams would flicker (design 18)', () => {
    for (const clock of [0, 4.4, 6.6]) expect(openingGlow(clock)).toBe(0)
    expect(openingGlow(7.3)).toBeCloseTo(0.5, 6)
    expect(openingGlow(8)).toBeCloseTo(1, 6)
  })
})

describe('the channels in the opening sequence', () => {
  it('come with the piece they start at, and go with the pieces', () => {
    const channels = new Channels(new THREE.Scene(), LOOKS.dark)
    channels.show(restingOf({ ...FIRST, mode: 'all' }), 'jump', 0)
    channels.show(restingOf(FIRST), 'opening', 0)
    channels.lightUp(0)
    const presenceAt = (clock: number) => [
      channels.stateAt('position-setup', clock).presence,
      channels.stateAt('rules-referee', clock).presence,
    ]

    expect(presenceAt(0)).toEqual([0, 0])
    expect(presenceAt(3.6)[0]).toBeCloseTo(1, 6)
    expect(presenceAt(4.08)[1]).toBeCloseTo(0, 6)
    expect(presenceAt(4.5)[1]).toBeCloseTo(1, 6)
    expect(presenceAt(7)).toEqual([1, 1])
    expect(presenceAt(8)).toEqual([0, 0])
  })
})

describe('the point in the opening sequence', () => {
  it('appears at the Pawn’s gate from 7.0 to 7.8', () => {
    const way = new PointWay()
    way.show(restingOf({ ...FIRST, mode: 'all' }), 'jump', 0)
    way.show(restingOf(FIRST), 'opening', 0)

    expect(way.presenceAt(7)).toBe(0)
    expect(way.presenceAt(7.4)).toBeCloseTo(0.5, 6)
    expect(way.presenceAt(7.8)).toBeCloseTo(1, 6)
  })
})

describe('the camera in the opening sequence', () => {
  const size = { width: 1440, height: 900 }
  const moment = { size, free: freeArea(size, false), reducedMotion: true }

  function openedFlight(): CameraFlight {
    const flight = new CameraFlight(FRAMINGS.closed('position'))
    flight.open(FRAMINGS.opening(), FRAMINGS.closed('position'), 0)
    return flight
  }

  function poseAt(flight: CameraFlight, clock: number) {
    flight.land(clock)
    return flight.place(new THREE.PerspectiveCamera(), { ...moment, clock })
  }

  it('looks at the whole row from the left, moving slowly, before it flies', () => {
    const flight = openedFlight()

    const first = poseAt(flight, 2.4)
    const later = poseAt(flight, 4.4)

    for (const { target, azimuth } of [first, later]) {
      expect(target.x).toBeCloseTo(-1.5, 6)
      expect(azimuth).toBeLessThan(-0.25)
    }
    expect(later.azimuth).toBeLessThan(first.azimuth - 0.02)
  })

  it('rests at the Pawn from 8.0 on', () => {
    const flight = openedFlight()

    expect(flight.ends).toBeCloseTo(8, 6)
    const { target, azimuth } = poseAt(flight, 8)
    expect(target.x).toBeCloseTo(-13.5, 6)
    expect(azimuth).toBeCloseTo(-0.5, 6)
  })

  it('is there at once when it is skipped', () => {
    const flight = openedFlight()
    poseAt(flight, 3)

    flight.finish()

    const { target, azimuth } = poseAt(flight, 3)
    expect(target.x).toBeCloseTo(-13.5, 6)
    expect(azimuth).toBeCloseTo(-0.5, 6)
  })
})
