// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The Pawn's plates (design 11.3 and 12.3, #300): when each comes, and how long its parts take to
// appear in their order. How they look is judged by eye: nothing is drawn.
import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { exampleTurn } from '../facts'
import type { SceneView } from '../sceneContract.ts'
import type { How } from '../tour.ts'
import { SCENE_WORDS } from '../words.ts'
import indexCss from '@/index.css?raw'
import { BOARD, LOOKS } from './colours.ts'
import { movementOf } from './movement.ts'
import { litRankAt } from './pawnPlates.ts'
import { Plates } from './plates.ts'
import { restingOf } from './views.ts'

beforeEach(() => {
  // jsdom draws no canvas: the plates stay blank.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

/** The plates, shown one view after the other as the scene does it. */
function platesAt(first: SceneView['step']) {
  const shown = { facts: exampleTurn, words: SCENE_WORDS, quality: 'full' } as const
  const plates = new Plates(new THREE.Scene(), shown, LOOKS.dark)
  let view: SceneView | null = null
  function show(
    step: SceneView['step'],
    how: How,
    clock: number,
    mode: SceneView['mode'] = 'step',
  ): void {
    const next = { step, mode }
    plates.show(restingOf(next), movementOf(view, next, how), clock)
    view = next
  }
  show(first, 'jump', 0)
  return { plates, show }
}

describe('a plate on Next', () => {
  it('fades in from 2.0 to 2.4 as the Pawn opens, and its parts appear from 2.2', () => {
    const { plates, show } = platesAt('position-start')

    show('position-board', 'travel', 0)

    expect(plates.stateAt('board', 2)).toEqual({ presence: 0, seconds: 0 })
    expect(plates.stateAt('board', 2.4).presence).toBeCloseTo(1, 6)
    expect(plates.stateAt('board', 2.2).seconds).toBe(0)
    expect(plates.stateAt('board', 3.2).seconds).toBeCloseTo(1, 6)
    // The board, four rows of moves, the pill and the foot line, 0.35 apart; the last fades in 0.3.
    expect(plates.ends).toBeCloseTo(2.2 + 6 * 0.35 + 0.3, 6)
  })

  it('comes from 1.3 to 1.7 between two stations, after the one before it has gone', () => {
    const { plates, show } = platesAt('position-board')

    show('position-fen', 'travel', 0)

    expect(plates.stateAt('board', 0.4).presence).toBe(0)
    expect(plates.stateAt('fen', 1.3).presence).toBe(0)
    expect(plates.stateAt('fen', 1.7).presence).toBeCloseTo(1, 6)
    expect(plates.stateAt('fen', 1.5).seconds).toBe(0)
    // The board, eight ranks of 0.25, the five fields and the whole line.
    expect(plates.ends).toBeCloseTo(1.5 + 0.35 + 8 * 0.25 + 0.35 + 0.3, 6)
  })

  it('fills four blanks before its foot line at step 1.3', () => {
    const { plates, show } = platesAt('position-fen')

    show('position-message', 'travel', 0)

    expect(plates.ends).toBeCloseTo(1.5 + 5 * 0.35 + 0.3, 6)
  })

  it('goes from 0 to 0.5 on the way to the next piece', () => {
    const { plates, show } = platesAt('position-message')

    show('setup-arrive', 'travel', 0)

    expect(plates.stateAt('message', 0.25).presence).toBeCloseTo(0.5, 6)
    expect(plates.stateAt('message', 0.5).presence).toBe(0)
  })
})

describe('a plate is complete', () => {
  it('at once from an address, and the others are not there', () => {
    const { plates } = platesAt('position-fen')

    const complete = plates.stateAt('fen', 0)
    expect(complete.presence).toBe(1)
    expect(complete.seconds).toBeCloseTo(3, 6)
    expect(plates.stateAt('board', 0).presence).toBe(0)
    expect(plates.stateAt('message', 0).presence).toBe(0)
    expect(plates.ends).toBeLessThanOrEqual(0)
  })

  it('as it comes back on Previous', () => {
    const { plates, show } = platesAt('position-message')

    show('position-fen', 'settle', 0)

    expect(plates.stateAt('fen', 1.4).presence).toBeCloseTo(1, 6)
    expect(plates.stateAt('fen', 1).seconds).toBeCloseTo(3, 6)
  })

  it('with the two others when the reader looks inside', () => {
    const { plates, show } = platesAt('position-start')

    show('position-start', 'settle', 0, 'inside')

    for (const id of ['board', 'fen', 'message'] as const)
      expect(plates.stateAt(id, 2).presence).toBeCloseTo(1, 6)
  })

  it('at once when motion is reduced on the way', () => {
    const { plates, show } = platesAt('position-start')
    show('position-board', 'travel', 0)

    plates.finish()

    expect(plates.stateAt('board', 0.1).presence).toBe(1)
    expect(plates.stateAt('board', 0.1).seconds).toBeCloseTo(2.4, 6)
  })
})

describe('the blue frame of the FEN plate', () => {
  it.each([
    [0, null],
    [0.35, 8],
    [0.61, 7],
    [2.11, 1],
    // It ends on rank 6, whose text shows both kinds of sign (design 12.3).
    [2.36, 6],
    [3, 6],
  ])('after %d s is on rank %s', (seconds, rank) => {
    expect(litRankAt(seconds)).toBe(rank)
  })
})

describe('the board on a plate', () => {
  it('has the colours of the app’s own board', () => {
    expect(indexCss).toContain(`--board-square-light: ${BOARD.light};`)
    expect(indexCss).toContain(`--board-square-dark: ${BOARD.dark};`)
    expect(indexCss).toContain(`--board-piece-white: ${BOARD.white};`)
    expect(indexCss).toContain(`--board-piece-black: ${BOARD.black};`)
  })
})
