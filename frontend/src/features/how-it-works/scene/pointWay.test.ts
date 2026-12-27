// @vitest-environment node
// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The point's way through a piece and on to the next (design 5, 11.1 to 11.3, #299 to #304): where it waits, when it
// travels, and that it is never seen at a station. Pure three.js numbers: nothing is drawn.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { How, StepId } from '../tour.ts'
import { channelCurve } from './channelWays.ts'
import { movementOf } from './movement.ts'
import { PointWay } from './pointWay.ts'
import { restingOf } from './views.ts'

/** The point, shown one step after the other as the scene does it. Every piece stands open. */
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

  it('goes on from above the Queen’s crown through the channel to the Knight’s gate', () => {
    const { way, show } = pointAt('model-request')

    show('tools-arrive', 'travel', 0)

    for (const clock of [0, 1, 2, 3, 3.4]) expect(way.presenceAt(clock)).toBe(1)
    const place = way.placeAt(3.4, () => 0)
    // 0.35 outside the Knight's foot of 1.5, on the Queen's side; he stands at (2.7, 0).
    expect(place.x).toBeCloseTo(0.845, 2)
    expect(place.y).toBeCloseTo(GATE, 6)
    expect(place.z).toBeCloseTo(0, 2)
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

describe('the point at the Pawn', () => {
  /** Its gate faces (−0.93, 0.36), and the point waits 0.35 outside a foot of 1.35 (design 8.3, 11.1). */
  const PAWN_GATE = { x: -15.09, y: GATE, z: 2.616 }

  it('waits outside the gate no channel comes to at step 1.0', () => {
    const { way } = pointAt('position-start')

    const place = way.placeAt(0, () => 0)

    expect(way.presenceAt(0)).toBe(1)
    expect(place.x).toBeCloseTo(PAWN_GATE.x, 2)
    expect(place.y).toBeCloseTo(PAWN_GATE.y, 6)
    expect(place.z).toBeCloseTo(PAWN_GATE.z, 2)
  })

  it.each([
    ['position-board', 1.78],
    ['position-fen', 4.9],
    ['position-message', 7.35],
  ] as const)('is in its gap and not shown at the plate of %s', (step, height) => {
    const { way, heightAt } = pointAt(step)

    expect(way.presenceAt(0)).toBe(0)
    expect(heightAt(0)).toBeCloseTo(height, 6)
  })

  it('goes out there and comes back at the Queen from the map, without travel', () => {
    const { way, show } = pointAt('position-start')

    show('model-arrive', 'settle', 0)

    expect(way.placeAt(0.3, () => 0).x).toBeCloseTo(PAWN_GATE.x, 2)
    expect(way.presenceAt(0.4)).toBe(0)
    // Left of the Queen, who stands at −2.7 with a foot of 1.6.
    expect(way.placeAt(0.4, () => 0).x).toBeGreaterThan(-4.8)
    expect(way.presenceAt(1.4)).toBeCloseTo(1, 6)
  })
})

describe('the point at the Knight', () => {
  // The middles of his gaps while he is open, by hand from design 8.1 and 8.3: 0.5 + 1, 0.85 + 3, 1.3 + 5.
  it.each([
    ['tools-readable', 1.5],
    ['tools-which', 3.85],
    ['tools-facts', 6.3],
  ] as const)('is in its gap and not shown at the plate of %s', (step, height) => {
    const { way, heightAt } = pointAt(step)

    expect(way.presenceAt(0)).toBe(0)
    expect(heightAt(0)).toBeCloseTo(height, 6)
  })
})

describe('the point in the round trip', () => {
  /** 0.35 outside the Queen's foot of 1.6 on the Knight's side, and outside his of 1.5 on hers. */
  const QUEEN_RIGHT = { x: -0.745, y: GATE, z: 0 }
  const KNIGHT_LEFT = { x: 0.845, y: GATE, z: 0 }
  /** Closed: the exits of 5.825 and 4.27, three seams of 0.026, and 0.12 above. */
  const ABOVE_QUEEN = { x: -2.7, y: 6.023, z: 0 }
  const ABOVE_KNIGHT = { x: 2.7, y: 4.468, z: 0 }

  /** Where the point is at `clock` while both pieces are closed. */
  function at(way: PointWay, clock: number) {
    return way.placeAt(clock, () => 0)
  }
  function expectAt(place: THREE.Vector3, { x, y, z }: { x: number; y: number; z: number }): void {
    expect(place.distanceTo(new THREE.Vector3(x, y, z))).toBeCloseTo(0, 1)
  }

  it.each([
    ['tools-answer', 'the Queen’s right gate', QUEEN_RIGHT],
    ['tools-again', 'the Knight’s left gate', KNIGHT_LEFT],
    ['tools-try', 'the Queen’s right gate', QUEEN_RIGHT],
    ['tools-decision', 'the Knight’s left gate', KNIGHT_LEFT],
  ] as const)('rests at %s at %s', (step, _, gate) => {
    const { way } = pointAt(step)

    expect(way.presenceAt(0)).toBe(1)
    expectAt(at(way, 0), gate)
  })

  it.each([
    ['tools-answer', 'tools-again', ABOVE_QUEEN, KNIGHT_LEFT],
    ['tools-again', 'tools-try', ABOVE_KNIGHT, QUEEN_RIGHT],
    ['tools-try', 'tools-decision', ABOVE_QUEEN, KNIGHT_LEFT],
  ] as const)(
    'goes from %s to %s up through the piece by 1.6 and through the channel by 3.6',
    (from, to, top, gate) => {
      const { way, show } = pointAt(from)
      const start = at(way, 0)

      show(to, 'travel', 0)

      expect(at(way, 0.2).distanceTo(start)).toBeCloseTo(0, 6)
      expectAt(at(way, 1.6), top)
      expectAt(at(way, 3.6), gate)
      expect(way.presenceAt(2.5)).toBe(1)
      expect(way.ends).toBeCloseTo(3.6, 6)
    },
  )

  it('leaves the Knight through his head and takes the way back at step 4.4', () => {
    const { way, show } = pointAt('tools-facts')

    show('tools-answer', 'travel', 0)

    expectAt(at(way, 1.3), ABOVE_KNIGHT)
    expectAt(at(way, 3.4), QUEEN_RIGHT)
  })

  it('never jumps on its way', () => {
    const { way, show } = pointAt('tools-answer')
    show('tools-again', 'travel', 0)
    // At its fastest, inside the Queen, it goes 30 units a second.
    const step = 0.001

    for (let clock = 0; clock < 3.8; clock += step)
      expect(at(way, clock).distanceTo(at(way, clock + step))).toBeLessThan(0.05)
  })

  it('goes with the Queen when the reader looks inside the Knight, and comes back with her', () => {
    const { way } = pointAt('tools-answer')

    way.show(restingOf({ step: 'tools-answer', mode: 'inside' }), 'look-inside', 0)
    expect(way.presenceAt(0.4)).toBe(0)

    way.show(restingOf({ step: 'tools-answer', mode: 'step' }), 'close-piece', 5)
    expect(way.presenceAt(6.4)).toBeCloseTo(1, 6)
    expectAt(at(way, 6.4), QUEEN_RIGHT)
  })

  it('stays at the Knight’s gate when the reader looks inside him from there', () => {
    const { way } = pointAt('tools-again')

    way.show(restingOf({ step: 'tools-again', mode: 'inside' }), 'look-inside', 0)

    for (const clock of [0, 0.4, 2]) expect(way.presenceAt(clock)).toBe(1)
    expectAt(at(way, 2), KNIGHT_LEFT)
  })
})

describe('the point at the Rook', () => {
  // The middles of his gaps while he is open, by hand from design 8.1 and 8.3: 0.75 + 1, 1.9 + 3, 3 + 5 and
  // 3.55 + 7.
  it.each([
    ['rules-legal', 1.75],
    ['rules-refused', 4.9],
    ['rules-moves', 8],
    ['rules-recorded', 10.55],
  ] as const)('is in its gap and not shown at the plate of %s', (step, height) => {
    const { way, heightAt } = pointAt(step)

    expect(way.presenceAt(0)).toBe(0)
    expect(heightAt(0)).toBeCloseTo(height, 6)
  })

  it('comes up through the closed Knight by 1.4 and through the channel by 3.5', () => {
    const { way, show } = pointAt('tools-decision')
    const at = (clock: number) => way.placeAt(clock, () => 0)
    const start = at(0)

    show('rules-arrive', 'travel', 0)

    expect(at(0.2).distanceTo(start)).toBeCloseTo(0, 6)
    // Above the Knight: his exit of 4.27, three seams of 0.026, and 0.12.
    expect(at(1.4).distanceTo(new THREE.Vector3(2.7, 4.468, 0))).toBeCloseTo(0, 6)
    // 0.35 outside the Rook's foot of 1.5, on the Knight's side; he stands at (8.1, 0.7).
    expect(at(3.5).distanceTo(new THREE.Vector3(6.266, GATE, 0.462))).toBeCloseTo(0, 1)
    for (const clock of [0, 1.4, 2.5, 3.5]) expect(way.presenceAt(clock)).toBe(1)
    expect(way.ends).toBeCloseTo(3.5, 6)
  })
})

describe('the point and the view of all six pieces', () => {
  /** On step 3.0 since second 0, then the view of all six at second 5. */
  function amongAllSix() {
    const way = new PointWay()
    const step = { step: 'model-arrive', mode: 'step' } as const
    const all = { step: 'model-arrive', mode: 'all' } as const
    way.show(restingOf(step), 'jump', 0)
    way.show(restingOf(all), movementOf(step, all, 'settle'), 5)
    return { way, all }
  }

  it('is not there: it goes out at once', () => {
    const { way } = amongAllSix()

    expect(way.presenceAt(5)).toBe(1)
    expect(way.presenceAt(5.4)).toBe(0)
    expect(way.presenceAt(9)).toBe(0)
  })

  it('appears at the gate of the entered piece in the last 0.8 of the camera’s way', () => {
    const { way, all } = amongAllSix()
    const rook = { step: 'rules-arrive', mode: 'step' } as const

    way.show(restingOf(rook), movementOf(all, rook, 'settle'), 10)

    expect(way.presenceAt(11.8)).toBeCloseTo(0, 6)
    expect(way.presenceAt(12.6)).toBeCloseTo(1, 6)
    // He stands at 8.1 with a foot of 1.5, and the Knight is to the left of him.
    const place = way.placeAt(12.6, () => 0)
    expect(place.y).toBeCloseTo(GATE, 6)
    expect(place.x).toBeLessThan(8.1 - 1.5)
    expect(place.x).toBeGreaterThan(8.1 - 2)
  })
})

describe('the point at the King', () => {
  // The middles of his gaps while he is open, by hand from design 8.1 and 8.3: 0.95 + 1, 3.7 + 3 and 4.15 + 5.
  it.each([
    ['referee-positions', 1.95],
    ['referee-costs', 6.7],
    ['referee-accuracy', 9.15],
  ] as const)('is in its gap and not shown at the plate of %s', (step, height) => {
    const { way, heightAt } = pointAt(step)

    expect(way.presenceAt(0)).toBe(0)
    expect(heightAt(0)).toBeCloseTo(height, 6)
  })

  it('comes through the channel from the Rook to his gate by 3.4', () => {
    const { way, show } = pointAt('rules-recorded')

    show('referee-asleep', 'travel', 0)

    // 0.35 outside his foot of 1.65, on the Rook's side; he stands at (13.5, 2).
    const gate = new THREE.Vector3(11.551, GATE, 1.531)
    expect(way.placeAt(3.4, () => 0).distanceTo(gate)).toBeCloseTo(0, 2)
    for (const clock of [1.3, 2.5, 3.4]) expect(way.presenceAt(clock)).toBe(1)
  })

  it('goes up to his last gap and never past it, although no channel leaves him', () => {
    const { show, heightAt } = pointAt('referee-costs')

    show('referee-accuracy', 'travel', 0)

    for (let clock = 0; clock <= 1.4; clock += 0.05)
      expect(heightAt(clock)).toBeLessThanOrEqual(9.15 + 1e-6)
  })
})

describe('the point on the way to the next piece', () => {
  /** The place at `clock` while both pieces are closed. */
  const at = (way: PointWay, clock: number) => way.placeAt(clock, () => 0)
  /** The Bishop closed: his height of 5.12, four seams of 0.026, and 0.12 above. */
  const ABOVE_BISHOP = { x: -8.1, y: 5.344, z: 0.7 }

  /** The point on its way from the Bishop's last station to the Queen since second 0. */
  function crossing() {
    const point = pointAt('setup-prompt')
    point.show('model-arrive', 'travel', 0)
    return point
  }

  it('goes up to the top from 0.4 to 1.3', () => {
    const { way } = crossing()

    expect(way.presenceAt(0.4)).toBe(0)
    expect(way.presenceAt(1)).toBe(1)
    expect(at(way, 1.3).x).toBeCloseTo(ABOVE_BISHOP.x, 6)
    expect(at(way, 1.3).y).toBeCloseTo(ABOVE_BISHOP.y, 6)
    expect(at(way, 1.3).z).toBeCloseTo(ABOVE_BISHOP.z, 6)
  })

  it('is at the gate of the Queen at 3.4, where an address puts it', () => {
    const { way } = crossing()

    const place = at(way, 3.4)

    expect(place.distanceTo(at(pointAt('model-arrive').way, 0))).toBeCloseTo(0, 6)
    expect(way.presenceAt(3.4)).toBe(1)
    expect(way.ends).toBeCloseTo(3.4, 6)
  })

  it('stays inside the channel between the two', () => {
    const { way } = crossing()
    const line = channelCurve('setup-model').getSpacedPoints(2000)

    for (const clock of [1.8, 2, 2.2, 2.35, 2.5, 2.8]) {
      const place = at(way, clock)
      // The tube's radius is 0.035 (design 8.4).
      expect(Math.min(...line.map((point) => point.distanceTo(place)))).toBeLessThan(0.035)
    }
  })

  it.each([
    ['position-message', 'setup-arrive'],
    ['setup-prompt', 'model-arrive'],
    ['model-request', 'tools-arrive'],
    ['rules-recorded', 'referee-asleep'],
  ] as const)('never jumps between %s and %s', (from, to) => {
    const { way, show } = pointAt(from)
    show(to, 'travel', 0)
    const step = 0.01

    for (let clock = 0.4; clock < 3.6; clock += step)
      expect(at(way, clock).distanceTo(at(way, clock + step))).toBeLessThan(0.25)
  })

  it('draws its trail through the channel also once it has arrived', () => {
    const { way } = crossing()

    const trail = way.trailAt(3.5, () => 0)

    expect(trail[0]?.distanceTo(at(way, 3.4))).toBeCloseTo(0, 6)
    expect(trail.at(-1)?.distanceTo(at(way, 2.7))).toBeCloseTo(0, 6)
  })

  it('is at the gate at once when Next comes on the way', () => {
    const { way, show } = crossing()

    show('model-tokens', 'travel', 2)

    expect(at(way, 2).distanceTo(at(pointAt('model-arrive').way, 0))).toBeCloseTo(0, 6)
  })

  it('goes out in the channel when Previous comes on the way, and is back in its gap', () => {
    const { way, show } = crossing()
    const before = at(way, 2.35)

    show('setup-prompt', 'settle', 2.35)

    expect(at(way, 2.5).distanceTo(before)).toBeCloseTo(0, 6)
    // The Bishop's last gap, closed: 4.25 and three and a half seams.
    expect(at(way, 2.75).y).toBeCloseTo(4.341, 6)
  })

  it('goes out in the channel when the map leads back on the way, and is at that gate again', () => {
    const { way, show } = pointAt('position-message')
    show('setup-arrive', 'travel', 0)
    const before = at(way, 2.35)

    show('position-start', 'settle', 2.35)

    const pawnGate = at(pointAt('position-start').way, 0)
    expect(at(way, 2.5).distanceTo(before)).toBeCloseTo(0, 6)
    for (const clock of [2.75, 5]) expect(at(way, clock).distanceTo(pawnGate)).toBeCloseTo(0, 6)
    expect(way.presenceAt(5)).toBe(1)
  })

  it('goes out in the channel when the reader looks inside on the way', () => {
    const { way } = crossing()
    const before = at(way, 2.35)

    way.show(restingOf({ step: 'model-arrive', mode: 'inside' }), 'look-inside', 2.35)

    expect(at(way, 2.5).distanceTo(before)).toBeCloseTo(0, 6)
    expect(way.presenceAt(2.75)).toBeCloseTo(0, 6)
    expect(at(way, 2.75).y).toBeCloseTo(GATE, 6)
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
