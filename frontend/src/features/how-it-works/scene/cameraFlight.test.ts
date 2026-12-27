// @vitest-environment node
// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The camera's path (design 5, 10.3 and 11.3): what it does with a new destination while it is
// still on its way to another one. Pure three.js numbers: nothing is drawn.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { FIELD_OF_VIEW, freeArea } from '../fit.ts'
import type { WholeId } from '../tour.ts'
import { CameraFlight } from './cameraFlight.ts'
import { FRAMINGS } from './framings.ts'
import { filmEase, MovingNumber } from './motion.ts'
import { movementOf, TIMES } from './movement.ts'
import { PointWay } from './pointWay.ts'
import { restingOf } from './views.ts'

const WINDOW = { width: 1440, height: 900 }
/** Reduced motion only takes the resting drift away, so a position says where the path is. */
const MOMENT = { size: WINDOW, free: freeArea(WINDOW, false), reducedMotion: true }

function restingAt(whole: WholeId): CameraFlight {
  return new CameraFlight(FRAMINGS.closed(whole))
}

/** Where the camera stands at `clock`, as a frame of the scene finds it, and how far away. */
function frameAt(flight: CameraFlight, clock: number) {
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, WINDOW.width / WINDOW.height)
  flight.land(clock)
  const { distance, target } = flight.place(camera, { ...MOMENT, clock })
  return { position: camera.position.clone(), distance, target }
}

/** Where in the window the reader sees a place of the world at `clock`, in CSS pixels. */
function seenAt(flight: CameraFlight, place: THREE.Vector3, clock: number) {
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, WINDOW.width / WINDOW.height)
  flight.land(clock)
  flight.place(camera, { ...MOMENT, clock })
  const { x, y } = place.clone().project(camera)
  return { x: ((x + 1) / 2) * WINDOW.width, y: ((1 - y) / 2) * WINDOW.height }
}

function positionAt(flight: CameraFlight, clock: number): THREE.Vector3 {
  return frameAt(flight, clock).position
}

/** Where the Bishop stands in the row (design 8.1). */
const BISHOP_X = -8.1

/** A camera on its way from the Bishop to the Queen since second 0: it flies from 0.8 to 4.0. */
function onItsWay(): CameraFlight {
  const flight = restingAt('setup')
  positionAt(flight, 0)
  flight.flyTo(FRAMINGS.closed('model'), 'next-piece', 0)
  return flight
}

describe('the camera on Next', () => {
  it('waits for the point before it flies to the side', () => {
    const flight = onItsWay()

    expect(frameAt(flight, 0.8).target.x).toBeCloseTo(BISHOP_X, 6)
    expect(frameAt(flight, 1.6).target.x).toBeGreaterThan(BISHOP_X)
  })

  it('does not jump when Next comes during a flight', () => {
    const flight = onItsWay()
    const before = positionAt(flight, 2.4)

    flight.flyTo(FRAMINGS.closed('tools'), 'next-piece', 2.4)

    expect(positionAt(flight, 2.4).distanceTo(before)).toBeCloseTo(0, 6)
  })

  it('flies on at once when Next comes during a flight', () => {
    const flight = onItsWay()
    positionAt(flight, 2.4)

    flight.flyTo(FRAMINGS.closed('tools'), 'next-piece', 2.4)
    const pressed = positionAt(flight, 2.4)

    // Half a second later, well inside the 0.8 s a flight from rest waits.
    expect(positionAt(flight, 2.9).distanceTo(pressed)).toBeGreaterThan(0.01)
  })

  it('arrives when a flight from rest would', () => {
    const flight = onItsWay()
    positionAt(flight, 2.4)

    flight.flyTo(FRAMINGS.closed('tools'), 'next-piece', 2.4)

    const there = positionAt(restingAt('tools'), 0)
    expect(positionAt(flight, 6.3).distanceTo(there)).toBeGreaterThan(0.001)
    expect(positionAt(flight, 6.4).distanceTo(there)).toBeCloseTo(0, 6)
  })
})

describe('the camera when Next is pressed again and again', () => {
  /** Eight presses, `apart` seconds from one to the next, the first at second 0. */
  const PRESSES = 8

  it('flies as after one press while the presses stay within one piece', () => {
    const once = onItsWay()
    const again = onItsWay()

    for (let tenth = 0; tenth <= 45; tenth++) {
      const clock = tenth / 10
      const press = tenth / 5
      if (Number.isInteger(press) && press > 0 && press < PRESSES)
        again.flyTo(FRAMINGS.closed('model'), 'station', clock)
      expect(positionAt(again, clock).distanceTo(positionAt(once, clock))).toBeCloseTo(0, 6)
    }
    expect(again.ends).toBe(-Infinity)
  })

  // Every 0.5 s the camera never gets past its wait; every 1.5 s it is in the air at each press.
  it.each([0.5, 1.5])(
    'never jumps and rises no higher than one flight, %s s apart across pieces',
    (apart) => {
      const flight = onItsWay()
      /** The farthest one flight goes: the farther of the two framings and its rise of 12%. */
      const highest = frameAt(restingAt('model'), 0).distance * 1.12

      for (let tenth = 0; tenth <= PRESSES * apart * 10 + 50; tenth++) {
        const clock = tenth / 10
        const press = tenth / (apart * 10)
        if (Number.isInteger(press) && press > 0 && press < PRESSES) {
          const before = positionAt(flight, clock)
          flight.flyTo(FRAMINGS.closed(press % 2 === 0 ? 'model' : 'tools'), 'next-piece', clock)
          expect(positionAt(flight, clock).distanceTo(before)).toBeCloseTo(0, 6)
        }
        expect(frameAt(flight, clock).distance).toBeLessThanOrEqual(highest)
      }
    },
  )

  it('waits again when Next comes before it has taken off', () => {
    const flight = onItsWay()
    positionAt(flight, 0.4)

    flight.flyTo(FRAMINGS.closed('tools'), 'next-piece', 0.4)

    expect(frameAt(flight, 1.2).target.x).toBeCloseTo(BISHOP_X, 6)
    const there = positionAt(restingAt('tools'), 0)
    expect(positionAt(flight, 4.4).distanceTo(there)).toBeCloseTo(0, 6)
  })
})

describe('the camera on Previous', () => {
  it('turns back from where it is, without a jump', () => {
    const flight = onItsWay()
    const before = positionAt(flight, 2.4)

    flight.flyTo(FRAMINGS.closed('setup'), 'settle', 2.4)

    expect(positionAt(flight, 2.4).distanceTo(before)).toBeCloseTo(0, 6)
    expect(positionAt(flight, 4.4).distanceTo(positionAt(restingAt('setup'), 0))).toBeCloseTo(0, 6)
  })
})

describe('the camera on "Look inside"', () => {
  it('flies also where only the direction and the box change', () => {
    const flight = restingAt('position')
    const before = positionAt(flight, 0)

    flight.flyTo(FRAMINGS.inside('position'), 'look-inside', 0)

    expect(positionAt(flight, 0).distanceTo(before)).toBeCloseTo(0, 6)
    const there = positionAt(new CameraFlight(FRAMINGS.inside('position')), 0)
    expect(positionAt(flight, 2.5).distanceTo(there)).toBeGreaterThan(0.0001)
    expect(positionAt(flight, 2.6).distanceTo(there)).toBeCloseTo(0, 6)
  })
})

describe('the camera and the view of all six pieces', () => {
  /** Where the camera of "All six" looks: the middle of the row (design 10.2). */
  const MIDDLE = new THREE.Vector3(0, 3.2, 0.9)
  /** By hand from design 10.1: 40px left and right, 150 above and 130 below at 1440 × 900. */
  const MIDDLE_OF_THE_WINDOW = { x: 720, y: 460 }

  it('draws the middle of the row in the middle of the window, by 3.0', () => {
    const flight = restingAt('model')

    flight.flyTo(FRAMINGS.all(), 'show-all', 0)

    expect(flight.ends).toBe(3)
    const seen = seenAt(flight, MIDDLE, 3)
    expect(seen.x).toBeCloseTo(MIDDLE_OF_THE_WINDOW.x, 3)
    expect(seen.y).toBeCloseTo(MIDDLE_OF_THE_WINDOW.y, 3)
  })

  it('comes to an entered piece by 2.6', () => {
    const flight = new CameraFlight(FRAMINGS.all())

    flight.flyTo(FRAMINGS.closed('rules'), 'leave-all', 0)

    expect(flight.ends).toBeCloseTo(2.6, 6)
    expect(positionAt(flight, 2.6).distanceTo(positionAt(restingAt('rules'), 0))).toBeCloseTo(0, 6)
  })

  it('turns back on the way without a jump in the picture', () => {
    const flight = restingAt('model')
    positionAt(flight, 0)
    flight.flyTo(FRAMINGS.all(), 'show-all', 0)
    const before = seenAt(flight, MIDDLE, 1.4)

    flight.flyTo(FRAMINGS.closed('model'), 'leave-all', 1.4)

    const after = seenAt(flight, MIDDLE, 1.4)
    expect(after.x).toBeCloseTo(before.x, 3)
    expect(after.y).toBeCloseTo(before.y, 3)
  })
})

describe('the camera when motion is reduced during a flight', () => {
  it('is at its destination at once', () => {
    const flight = onItsWay()
    positionAt(flight, 2.4)

    flight.finish()

    expect(positionAt(flight, 2.4).distanceTo(positionAt(restingAt('model'), 0))).toBeCloseTo(0, 6)
    expect(flight.ends).toBe(-Infinity)
  })
})

describe('the camera the reader turned', () => {
  /** The camera at the Queen, dragged 200px to the left and 50px down and zoomed out at second 0. */
  function turned(): CameraFlight {
    const flight = restingAt('model')
    flight.turn(-200, 50, 0)
    flight.zoom(300, 0)
    return flight
  }

  /** The camera's direction from its target, and its distance. */
  function poseAt(flight: CameraFlight, clock: number) {
    const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, WINDOW.width / WINDOW.height)
    return flight.place(camera, { ...MOMENT, clock })
  }

  it('turns 0.005 rad per pixel sideways and 0.004 up and down (design 5)', () => {
    const before = poseAt(restingAt('model'), 0)

    const after = poseAt(turned(), 0)

    expect(after.azimuth - before.azimuth).toBeCloseTo(1, 6)
    expect(after.polar - before.polar).toBeCloseTo(-0.2, 6)
  })

  it.each([
    ['down', 9999, -0.75],
    ['up', -9999, 0.45],
  ])('stops turning %s at its limit', (_, pixels, limit) => {
    const flight = restingAt('model')
    const before = poseAt(flight, 0)

    flight.turn(0, pixels, 0)

    expect(poseAt(flight, 0).polar - before.polar).toBeCloseTo(limit, 6)
  })

  it.each([
    ['closer', -9999, 0.55],
    ['farther', 9999, 1.8],
  ])('stops coming %s at its limit', (_, wheel, limit) => {
    const flight = restingAt('model')
    const before = poseAt(flight, 0)

    flight.zoom(wheel, 0)

    expect(poseAt(flight, 0).distance / before.distance).toBeCloseTo(limit, 6)
  })

  it('stays turned while the step stays', () => {
    const flight = turned()

    expect(positionAt(flight, 30).distanceTo(positionAt(flight, 0))).toBeCloseTo(0, 6)
    expect(flight.ends).toBeLessThanOrEqual(0)
  })

  it('eases back to the next step’s own framing, without a jump', () => {
    const flight = turned()
    const before = positionAt(flight, 1)

    flight.flyTo(FRAMINGS.tokens(), 'open', 1)

    expect(positionAt(flight, 1).distanceTo(before)).toBeCloseTo(0, 6)
    expect(flight.ends).toBeCloseTo(3.8, 6)
    const there = positionAt(new CameraFlight(FRAMINGS.tokens()), 0)
    expect(positionAt(flight, 3.8).distanceTo(there)).toBeCloseTo(0, 6)
  })

  it('eases back when it is turned during a flight and Next keeps the framing', () => {
    const flight = onItsWay()
    positionAt(flight, 2)
    flight.turn(100, 0, 2)

    flight.flyTo(FRAMINGS.closed('model'), 'station', 2)

    const there = positionAt(restingAt('model'), 0)
    expect(positionAt(flight, flight.ends).distanceTo(there)).toBeCloseTo(0, 6)
  })

  it('is straight at once when a step is shown at once', () => {
    const flight = turned()

    flight.flyTo(FRAMINGS.closed('model'), 'jump', 1)

    expect(positionAt(flight, 1).distanceTo(positionAt(restingAt('model'), 0))).toBeCloseTo(0, 6)
  })
})

describe('the camera on the way to the next piece', () => {
  it.each([
    ['position-message', 'setup-arrive'],
    ['setup-prompt', 'model-arrive'],
    ['model-request', 'tools-arrive'],
    ['tools-facts', 'tools-answer'],
    ['tools-decision', 'rules-arrive'],
    ['rules-recorded', 'referee-asleep'],
  ] as const)('keeps the point in sight all the way from %s to %s', (from, to) => {
    const first = restingOf({ step: from, mode: 'step' })
    const next = restingOf({ step: to, mode: 'step' })
    const flight = new CameraFlight(first.framing)
    const way = new PointWay()
    way.show(first, 'jump', 0)
    frameAt(flight, 0)
    const movement = movementOf({ step: from, mode: 'step' }, { step: to, mode: 'step' }, 'travel')
    flight.flyTo(next.framing, movement, 0, next.over)
    way.show(next, movement, 0)
    const closing = new MovingNumber(1, filmEase)
    closing.move(0, { to: 0, ...TIMES[movement].slices })
    /** The old piece closes; the next one is closed. */
    const opennessAt = (clock: number, whole: WholeId) =>
      whole === first.whole ? closing.at(clock) : 0

    for (let clock = 0.4; clock <= 4; clock += 0.1) {
      const { x, y } = seenAt(flight, way.placeAt(clock, opennessAt), clock)
      const { left, right, top, bottom } = MOMENT.free
      expect(x, `across at ${clock.toFixed(1)}`).toBeGreaterThan(left)
      expect(x, `across at ${clock.toFixed(1)}`).toBeLessThan(WINDOW.width - right)
      expect(y, `down at ${clock.toFixed(1)}`).toBeGreaterThan(top)
      expect(y, `down at ${clock.toFixed(1)}`).toBeLessThan(WINDOW.height - bottom)
    }
  })
})
