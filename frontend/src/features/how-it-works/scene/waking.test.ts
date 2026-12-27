// @vitest-environment node
// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The King asleep and awake (design 6.7, 9, 11.4, #305): when his seams light up, and in which order. How they
// look is judged by eye.
import { describe, expect, it } from 'vitest'
import { exampleTurn } from '../facts'
import { gameOverSeconds } from '../gameEnd.ts'
import type { SceneView } from '../sceneContract.ts'
import type { How } from '../tour.ts'
import { movementOf } from './movement.ts'
import { restingOf } from './views.ts'
import { Waking } from './waking.ts'

const SEAMS = [0, 1, 2]
const ASLEEP = [0, 0, 0]
const AWAKE = [1, 1, 1]
/**
 * By hand from design 6.7: Nxe5 is there at once, the four moves after it come 0.7 apart, the last at 2.8,
 * and the result 0.7 after that.
 */
const LAST_MOVE = 2.8
const GAME_OVER = 3.5

/** The King, shown one view after the other as the scene does it. */
function kingAt(first: SceneView['step']) {
  const waking = new Waking(gameOverSeconds(exampleTurn))
  let view: SceneView | null = null
  function show(
    step: SceneView['step'],
    how: How,
    clock: number,
    mode: SceneView['mode'] = 'step',
  ): void {
    const next = { step, mode }
    waking.show(restingOf(next), movementOf(view, next, how), clock)
    view = next
  }
  show(first, 'jump', 0)
  /** How awake each of his seams is, from the foot upward. */
  const seamsAt = (clock: number) => SEAMS.map((seam) => waking.at('referee', seam, clock))
  return { waking, show, seamsAt }
}

describe('the King on Next to step 6.0', () => {
  it('sleeps until the game is over, after its last move has appeared', () => {
    const { show, seamsAt } = kingAt('rules-recorded')

    show('referee-asleep', 'travel', 0)

    for (const clock of [0, 1.6, LAST_MOVE, GAME_OVER]) expect(seamsAt(clock)).toEqual(ASLEEP)
  })

  it('wakes from the foot upward in 1.2', () => {
    const { waking, show, seamsAt } = kingAt('rules-recorded')

    show('referee-asleep', 'travel', 0)

    const [lowest = NaN, middle = NaN, highest = NaN] = seamsAt(GAME_OVER + 0.6)
    expect(lowest).toBeCloseTo(1, 6)
    expect(middle).toBeGreaterThan(0)
    expect(middle).toBeLessThan(1)
    expect(highest).toBeCloseTo(0, 6)
    expect(seamsAt(GAME_OVER + 1.3)).toEqual(AWAKE)
    expect(waking.ends).toBeCloseTo(GAME_OVER + 1.2, 6)
  })

  it('is awake at once when Next comes before he has woken', () => {
    const { show, seamsAt } = kingAt('rules-recorded')
    show('referee-asleep', 'travel', 0)

    show('referee-positions', 'travel', 2)

    expect(seamsAt(2)).toEqual(AWAKE)
  })

  it('is awake at once when motion is reduced on the way', () => {
    const { waking, show, seamsAt } = kingAt('rules-recorded')
    show('referee-asleep', 'travel', 0)

    waking.finish()

    expect(seamsAt(0.1)).toEqual(AWAKE)
    expect(waking.ends).toBe(-Infinity)
  })

  it('is awake when the reader looks inside before he has woken, as the panel then shows the whole game', () => {
    const { show, seamsAt } = kingAt('rules-recorded')
    show('referee-asleep', 'travel', 0)

    show('referee-asleep', 'settle', 1, 'inside')

    expect(seamsAt(1)).toEqual(AWAKE)
  })

  it('sleeps again when the reader has gone back and comes once more', () => {
    const { show, seamsAt } = kingAt('referee-asleep')
    show('rules-recorded', 'settle', 0)

    show('referee-asleep', 'travel', 5)

    expect(seamsAt(5 + LAST_MOVE)).toEqual(ASLEEP)
    expect(seamsAt(5 + GAME_OVER + 1.3)).toEqual(AWAKE)
  })
})

describe('the King in every other case', () => {
  it.each(['referee-asleep', 'referee-positions', 'referee-accuracy'] as const)(
    'is awake at once at %s from an address',
    (step) => {
      expect(kingAt(step).seamsAt(0)).toEqual(AWAKE)
    },
  )

  it('is awake as the map leads to him', () => {
    const { show, seamsAt } = kingAt('position-start')

    show('referee-asleep', 'settle', 0)

    expect(seamsAt(0)).toEqual(AWAKE)
  })

  it('stays awake on Previous from his first plate', () => {
    const { show, seamsAt } = kingAt('referee-positions')

    show('referee-asleep', 'settle', 0)

    for (const clock of [0, 1, 2]) expect(seamsAt(clock)).toEqual(AWAKE)
  })

  it('stays awake until he is gone on Previous to the Rook', () => {
    const { show, seamsAt } = kingAt('referee-asleep')

    show('rules-recorded', 'settle', 0)

    // He fades away in 0.6 (design 9).
    expect(seamsAt(0.5)).toEqual(AWAKE)
    expect(seamsAt(0.6)).toEqual(ASLEEP)
  })

  it('sleeps among all six pieces before step 6.0', () => {
    const { show, seamsAt } = kingAt('rules-recorded')

    show('rules-recorded', 'settle', 0, 'all')

    expect(seamsAt(5)).toEqual(ASLEEP)
  })

  it('wakes before the reader’s eyes when all six are shown before the game of step 6.0 is over', () => {
    const { show, seamsAt } = kingAt('rules-recorded')
    show('referee-asleep', 'travel', 0)

    show('referee-asleep', 'settle', 1, 'all')

    expect(seamsAt(1)).toEqual(ASLEEP)
    expect(seamsAt(2.3)).toEqual(AWAKE)
  })

  it('is awake among all six pieces from step 6.0 on', () => {
    const { show, seamsAt } = kingAt('referee-asleep')

    show('referee-asleep', 'settle', 0, 'all')

    expect(seamsAt(0)).toEqual(AWAKE)
  })

  it('wakes before the reader’s eyes when he is entered asleep among all six', () => {
    const { show, seamsAt } = kingAt('rules-recorded')
    show('rules-recorded', 'jump', 0, 'all')

    show('referee-asleep', 'settle', 0)

    expect(seamsAt(0)).toEqual(ASLEEP)
    expect(seamsAt(1.3)).toEqual(AWAKE)
  })

  it('is the only piece that sleeps', () => {
    const { waking } = kingAt('position-start')

    expect(waking.at('rules', 0, 0)).toBeNull()
  })
})
