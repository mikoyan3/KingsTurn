// @vitest-environment node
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

/** Where the camera stands at `clock`, as a frame of the scene finds it. */
function positionAt(flight: CameraFlight, clock: number): THREE.Vector3 {
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, WINDOW.width / WINDOW.height)
  flight.land(clock)
  flight.place(camera, { ...MOMENT, clock })
  return camera.position.clone()
}

/** A camera on its way from the Bishop to the Queen since second 0: it flies from 0.8 to 4.0. */
function onItsWay(): CameraFlight {
  const flight = restingAt('setup')
  positionAt(flight, 0)
  flight.flyTo(FRAMINGS.closed('model'), 'travel', 0)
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

    flight.flyTo(FRAMINGS.closed('tools'), 'travel', 2.4)

    expect(positionAt(flight, 2.4).distanceTo(before)).toBeCloseTo(0, 6)
  })

  it('flies on at once when Next comes during a flight', () => {
    const flight = onItsWay()
    positionAt(flight, 2.4)

    flight.flyTo(FRAMINGS.closed('tools'), 'travel', 2.4)
    const pressed = positionAt(flight, 2.4)

    // Half a second later, well inside the 0.8 s a flight from rest waits.
    expect(positionAt(flight, 2.9).distanceTo(pressed)).toBeGreaterThan(0.1)
  })

  it('arrives when a flight from rest would', () => {
    const flight = onItsWay()
    positionAt(flight, 2.4)

    flight.flyTo(FRAMINGS.closed('tools'), 'travel', 2.4)

    const there = positionAt(restingAt('tools'), 0)
    expect(positionAt(flight, 6.3).distanceTo(there)).toBeGreaterThan(0.001)
    expect(positionAt(flight, 6.4).distanceTo(there)).toBeCloseTo(0, 6)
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

describe('the camera when motion is reduced during a flight', () => {
  it('is at its destination at once', () => {
    const flight = onItsWay()
    positionAt(flight, 2.4)

    flight.finish()

    expect(positionAt(flight, 2.4).distanceTo(positionAt(restingAt('model'), 0))).toBeCloseTo(0, 6)
    expect(flight.ends).toBe(-Infinity)
  })
})
