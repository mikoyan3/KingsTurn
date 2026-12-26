// @vitest-environment node
// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The point's way through the Queen (design 5, 11.1 to 11.3, #299): where it waits, when it travels,
// and that it is never seen at a station. Pure three.js numbers: nothing is drawn.
import { describe, expect, it } from 'vitest'
import type { How, StepId } from '../tour.ts'
import { movementOf } from './movement.ts'
import { PointWay } from './pointWay.ts'
import { restingOf } from './views.ts'

/** The point, shown one step after the other as the scene does it. The Queen stands open. */
function pointAt(first: StepId) {
  const way = new PointWay()
  let step: StepId | null = null
  function show(next: StepId, how: How, clock: number): void {
    const from = step === null ? null : ({ step, mode: 'step' } as const)
    const view = { step: next, mode: 'step' } as const
    way.show(restingOf(view), movementOf(from, view, how), clock)
    step = next
  }
  show(first, 'jump', 0)
  return { way, show, heightAt: (clock: number) => way.placeAt(clock, () => 1).y }
}

/** With the Queen open: the middles of her gaps (design 8.1, 8.3), and just above her crown. */
const GATE = 0.155
const FIRST_GAP = 1.87
const SECOND_GAP = 6.35
const ABOVE_CROWN = 11.645

describe('the point at rest', () => {
  it('waits just outside the gate on the Bishop’s side at step 3.0', () => {
    const { way } = pointAt('model-arrive')

    const place = way.placeAt(0, () => 0)

    expect(way.presenceAt(0)).toBe(1)
    expect(place.y).toBeCloseTo(GATE, 6)
    // The Queen stands at (−2.7, 0) with a foot of 1.6; the Bishop is to the left of her.
    expect(place.x).toBeLessThan(-2.7 - 1.6)
    expect(place.x).toBeGreaterThan(-2.7 - 2.1)
  })

  it('stands above the crown at step 3.4', () => {
    const { way, heightAt } = pointAt('model-request')

    expect(way.presenceAt(0)).toBe(1)
    expect(heightAt(0)).toBeCloseTo(ABOVE_CROWN, 6)
  })

  it.each(['model-tokens', 'model-weights', 'model-writing'] as const)(
    'is not shown at the station of %s',
    (step) => {
      expect(pointAt(step).way.presenceAt(0)).toBe(0)
    },
  )

  it('is not shown at a piece that is not built', () => {
    expect(pointAt('setup-arrive').way.presenceAt(0)).toBe(0)
  })
})

describe('the point on Next', () => {
  it('leaves the gate at 0.5 and goes out as it reaches the first gap at 2.1', () => {
    const { way, show, heightAt } = pointAt('model-arrive')

    show('model-tokens', 'travel', 0)

    expect(heightAt(0.5)).toBeCloseTo(GATE, 6)
    expect(way.presenceAt(1)).toBe(1)
    expect(heightAt(1.6)).toBeGreaterThan(GATE)
    expect(way.presenceAt(2)).toBeLessThan(1)
    expect(heightAt(2.1)).toBeCloseTo(FIRST_GAP, 6)
    expect(way.presenceAt(2.1)).toBe(0)
    expect(way.ends).toBeCloseTo(2.1, 6)
  })

  it('shows between two gaps, from 0.2 to 1.4', () => {
    const { way, show, heightAt } = pointAt('model-tokens')

    show('model-weights', 'travel', 0)

    expect(way.presenceAt(0.2)).toBe(0)
    expect(way.presenceAt(0.8)).toBe(1)
    expect(heightAt(0.8)).toBeGreaterThan(FIRST_GAP + 1)
    expect(heightAt(0.8)).toBeLessThan(SECOND_GAP - 1)
    expect(way.presenceAt(1.4)).toBe(0)
  })

  it('is at the gap at once when Next comes again on the way', () => {
    const { show, heightAt } = pointAt('model-arrive')
    show('model-tokens', 'travel', 0)

    show('model-weights', 'travel', 1)

    expect(heightAt(1)).toBeCloseTo(FIRST_GAP, 6)
  })

  it('goes out when the next piece is not built', () => {
    const { way, show } = pointAt('model-request')

    show('tools-arrive', 'travel', 0)

    expect(way.presenceAt(0.4)).toBe(0)
  })
})

describe('the point on Previous', () => {
  it('goes out where it is and comes back at the gate by 1.4, without travel', () => {
    const { way, show, heightAt } = pointAt('model-request')

    show('model-arrive', 'settle', 0)

    expect(heightAt(0.3)).toBeCloseTo(ABOVE_CROWN, 6)
    expect(way.presenceAt(0.4)).toBe(0)
    expect(heightAt(0.4)).toBeCloseTo(GATE, 6)
    expect(way.presenceAt(1.4)).toBeCloseTo(1, 6)
  })

  it('draws no trail from where it was before', () => {
    const { way, show } = pointAt('model-request')
    show('model-arrive', 'settle', 0)

    const trail = way.trailAt(0.5, () => 1)

    for (const { y } of trail) expect(y).toBeCloseTo(GATE, 6)
  })
})

describe('the trail', () => {
  it('starts at the point and lies along the way it came', () => {
    const { way, show, heightAt } = pointAt('model-tokens')
    show('model-weights', 'travel', 0)

    const heights = way.trailAt(0.8, () => 1).map(({ y }) => y)

    expect(heights[0]).toBeCloseTo(heightAt(0.8), 6)
    expect(heights).toEqual(heights.toSorted((a, b) => b - a))
    expect(heights.at(-1)).toBeCloseTo(FIRST_GAP, 1)
  })
})
