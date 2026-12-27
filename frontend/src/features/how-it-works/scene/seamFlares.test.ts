// @vitest-environment node
// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The seams that light up as the point passes them (design 6.5, 11.3, 18, #303): which, when and in what
// colour. How a flare looks is judged by eye.
import { describe, expect, it } from 'vitest'
import type { StepId } from '../tour.ts'
import type { Movement } from './movement.ts'
import { SeamFlares } from './seamFlares.ts'
import { restingOf } from './views.ts'

const SEAMS = [0, 1, 2]
/** Every hundredth of a second of a movement. */
const MOMENTS = Array.from({ length: 400 }, (_, index) => index / 100)

function flaresTo(step: StepId, movement: Movement = 'round-trip'): SeamFlares {
  const flares = new SeamFlares()
  flares.show(restingOf({ step, mode: 'step' }), movement, 0)
  return flares
}

/** The moments at which a seam is brighter than at rest. */
const litAt = (flares: SeamFlares, whole: 'model' | 'tools', seam: number) =>
  MOMENTS.filter((clock) => (flares.at(whole, seam, clock)?.strength ?? 0) > 0)

describe('the seams of the round trip', () => {
  it.each([
    ['tools-again', 'model', ['blue', 'orange', 'orange']],
    ['tools-try', 'tools', ['orange', 'blue', 'blue']],
    ['tools-decision', 'model', ['blue', 'orange', 'orange']],
  ] as const)(
    'light up one after another on the way to %s, the first in the colour the point comes in',
    (step, whole, colours) => {
      const flares = flaresTo(step)

      const starts = SEAMS.map((seam) => litAt(flares, whole, seam)[0] ?? Infinity)
      expect(starts).toEqual(starts.toSorted((a, b) => a - b))
      expect(new Set(starts).size).toBe(3)
      // The point is in the piece from 0.2 to 1.6 (design 11.3).
      expect(starts[0]).toBeGreaterThan(0.2)
      expect(starts[2]).toBeLessThan(1.6)
      expect(SEAMS.map((seam) => flares.at(whole, seam, 1.15)?.colour)).toEqual(colours)
    },
  )

  it('light up on the way from the Knight to the Rook, all in orange (design 6.6)', () => {
    const flares = flaresTo('rules-arrive', 'from-pair')

    const starts = SEAMS.map((seam) => litAt(flares, 'tools', seam)[0] ?? Infinity)
    expect(starts).toEqual(starts.toSorted((a, b) => a - b))
    // The point is in the Knight from 0.2 to 1.4 (design 11.3).
    expect(starts[0]).toBeGreaterThan(0.2)
    expect(starts[2]).toBeLessThan(1.4)
    SEAMS.forEach((seam, index) => {
      expect(flares.at('tools', seam, (starts[index] ?? NaN) + 0.1)?.colour).toBe('orange')
    })
  })

  it('light up once each, for half a second', () => {
    const flares = flaresTo('tools-again')

    for (const seam of SEAMS) {
      const lit = litAt(flares, 'model', seam)
      const [first = NaN, last = NaN] = [lit[0], lit.at(-1)]
      expect(last - first).toBeGreaterThan(0.45)
      expect(last - first).toBeLessThanOrEqual(0.5)
      // Without a pause between: one flash, not several (design 18).
      expect(lit).toHaveLength(Math.round((last - first) * 100) + 1)
    }
  })

  it('stay as they are in the piece the point does not pass', () => {
    const flares = flaresTo('tools-again')

    for (const seam of SEAMS) expect(litAt(flares, 'tools', seam)).toEqual([])
  })

  it.each(['jump', 'settle', 'to-pair', 'next-piece'] as const)(
    'do not flare on "%s"',
    (movement) => {
      const flares = flaresTo('tools-again', movement)

      for (const seam of SEAMS) expect(litAt(flares, 'model', seam)).toEqual([])
    },
  )

  it.each([
    ['settle', 'step'],
    ['look-inside', 'inside'],
  ] as const)(
    'do not begin to flare any more once "%s" has cancelled the way',
    (movement, mode) => {
      const flares = flaresTo('tools-again')
      const [first = NaN, second = NaN] = SEAMS.map((seam) => litAt(flares, 'model', seam)[0])
      const cancelled = (first + second) / 2

      flares.show(restingOf({ step: 'tools-answer', mode }), movement, cancelled)

      // The one that burns fades out by itself.
      expect(flares.at('model', 0, cancelled)?.strength).toBeGreaterThan(0)
      for (const seam of [1, 2]) expect(litAt(flares, 'model', seam)).toEqual([])
    },
  )

  it('are at rest at once when the movement is finished', () => {
    const flares = flaresTo('tools-again')

    flares.finish()

    for (const seam of SEAMS) expect(litAt(flares, 'model', seam)).toEqual([])
    expect(flares.ends).toBe(-Infinity)
  })
})
