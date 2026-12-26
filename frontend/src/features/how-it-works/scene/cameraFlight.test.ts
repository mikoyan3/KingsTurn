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
  const { distance } = flight.place(camera, { ...MOMENT, clock })
  return { position: camera.position.clone(), distance }
}

function positionAt(flight: CameraFlight, clock: number): THREE.Vector3 {
  return frameAt(flight, clock).position
}

/** A camera on its way from the Bishop to the Queen since second 0: it flies from 0.8 to 4.0. */
function onItsWay(): CameraFlight {
  const flight = restingAt('setup')
  positionAt(flight, 0)
  flight.flyTo(FRAMINGS.closed('model'), 'next-piece', 0)
  return flight
}

describe('the camera on Next', () => {
  it('waits for the point before it takes off from rest', () => {
    const flight = onItsWay()

    expect(positionAt(flight, 0.8).distanceTo(positionAt(restingAt('setup'), 0))).toBeCloseTo(0, 6)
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

    const rest = positionAt(restingAt('setup'), 0)
    expect(positionAt(flight, 1.2).distanceTo(rest)).toBeCloseTo(0, 6)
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
    // The Pawn is not built yet, so the middle of the closed and of the opened piece is one point.
    const flight = restingAt('position')
    const before = positionAt(flight, 0)

    flight.flyTo(FRAMINGS.inside('position'), 'look-inside', 0)

    expect(positionAt(flight, 0).distanceTo(before)).toBeCloseTo(0, 6)
    const there = positionAt(new CameraFlight(FRAMINGS.inside('position')), 0)
    expect(positionAt(flight, 2.5).distanceTo(there)).toBeGreaterThan(0.0001)
    expect(positionAt(flight, 2.6).distanceTo(there)).toBeCloseTo(0, 6)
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
