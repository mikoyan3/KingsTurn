// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The camera's path (design 10): the framing it rests at or its flight to the next one, and the
// pose that puts on the three.js camera.
import * as THREE from 'three'
import { fit, type Size } from '../fit.ts'
import type { Insets } from '../sceneContract.ts'
import type { Framing } from './framings.ts'
import {
  between,
  ends,
  filmEase,
  MovingNumber,
  progress,
  shortestTurn,
  type Span,
  type Timing,
  type Tween,
} from './motion.ts'
import { TIMES, travels, type Movement } from './movement.ts'

/** How far the resting camera drifts each way, in radians, and how long one round takes (design 10.3). */
const DRIFT = { azimuth: 0.012, azimuthSeconds: 57, polar: 0.006, polarSeconds: 37 }
/** How high the camera rises half-way through a flight, as a share of the smaller distance. */
const CRANE_RISE = 0.12

/** How far a drag turns the camera, in radians per CSS pixel, and how far up and down (design 5). */
const DRAG = { azimuth: 0.005, polar: 0.004, lowest: -0.75, highest: 0.45 }
/** How much each CSS pixel of the wheel changes the distance, and the limits of it (design 5). */
const WHEEL = { perPixel: 0.0012, closest: 0.55, farthest: 1.8 }

/** Where the camera is: what it looks at, from which direction, and how far away. */
interface Pose {
  target: THREE.Vector3
  azimuth: number
  polar: number
  distance: number
}

/** What the camera's place depends on besides its path. */
interface Moment {
  /** The window, in CSS pixels. */
  size: Size
  /** The free area of it (design 10.1). */
  free: Insets
  /** Seconds of the scene's clock. */
  clock: number
  reducedMotion: boolean
}

/**
 * How long the camera takes, and when it starts, for each movement (design 11.3). A camera that is
 * already flying does not stop for the point: it flies on from where it is (design 5), and arrives
 * when it would have from rest.
 */
function cameraTiming(
  movement: Movement,
  { samePlace, flying }: { samePlace: boolean; flying: boolean },
): Span {
  if (samePlace) return { delay: 0, duration: 0 }
  const { delay, duration } = TIMES[movement].camera
  return flying ? { delay: 0, duration: delay + duration } : { delay, duration }
}

function poseOf(framing: Framing, size: Size, free: Insets): Pose {
  const { x, y, z } = framing.target
  return {
    target: new THREE.Vector3(x, y, z),
    azimuth: framing.azimuth,
    polar: framing.polar,
    distance: fit(size, free, framing.box).distance,
  }
}

/** Whether two framings put the camera in the same place, seen the same way. */
function sameFraming(one: Framing, other: Framing): boolean {
  return (
    one.target.x === other.target.x &&
    one.target.y === other.target.y &&
    one.target.z === other.target.z &&
    one.box.width === other.box.width &&
    one.box.height === other.box.height &&
    one.azimuth === other.azimuth &&
    one.polar === other.polar
  )
}

/** Puts a number somewhere at once, whatever it was doing. */
function put(number: MovingNumber, to: number, clock: number): void {
  number.move(clock, { to, delay: 0, duration: 0 })
}

/** A flight from one framing to another. */
interface Flight extends Tween<Framing> {
  /** When its height and distance change, which may be ahead of the rest (design 11.3). */
  height: Timing
  /**
   * How much farther away than its first framing the camera was when it set off: the rise of the
   * flight it came out of. It falls away on the way, so that the camera does not jump (design 5).
   * The flight's own rise only adds what is missing up to it, so presses never stack up rises.
   */
  lift: number
}

export class CameraFlight {
  /** Where the camera rests; during a flight, where it took off. */
  private current: Framing
  private flight: Flight | null = null
  /** The window and its free area as the camera was last placed in them. */
  private view: Pick<Moment, 'size' | 'free'> | null = null
  /** How the reader has turned the camera away from the path, and how much farther it stands. */
  private readonly turned = {
    azimuth: new MovingNumber(0, filmEase),
    polar: new MovingNumber(0, filmEase),
    distance: new MovingNumber(1, filmEase),
  }

  constructor(first: Framing) {
    this.current = first
  }

  /** When the camera is at its framing, on the scene's clock; `-Infinity` while it rests. */
  get ends(): number {
    const { azimuth, polar, distance } = this.turned
    return Math.max(ends(this.flight), azimuth.ends, polar.ends, distance.ends)
  }

  /** The reader drags the picture by so many CSS pixels: the camera turns around the piece. */
  turn(across: number, down: number, clock: number): void {
    const { azimuth, polar } = this.turned
    const up = polar.at(clock) - down * DRAG.polar
    put(azimuth, azimuth.at(clock) - across * DRAG.azimuth, clock)
    put(polar, THREE.MathUtils.clamp(up, DRAG.lowest, DRAG.highest), clock)
  }

  /** The reader turns the wheel by so many CSS pixels: down goes farther away. */
  zoom(down: number, clock: number): void {
    const { distance } = this.turned
    const times = distance.at(clock) * Math.exp(down * WHEEL.perPixel)
    put(distance, THREE.MathUtils.clamp(times, WHEEL.closest, WHEEL.farthest), clock)
  }

  /**
   * Sends the camera to `to`: at once, or by a flight. One already under way is not finished first:
   * the camera flies on from where it is (design 5), and Next towards the framing it is already on
   * its way to changes nothing. A flight still waiting to take off counts as a camera at rest.
   */
  flyTo(to: Framing, movement: Movement, clock: number): void {
    const flying = this.flight !== null && clock >= this.flight.start
    this.straighten(cameraTiming(movement, { samePlace: false, flying }), clock)
    if (travels(movement) && this.flight !== null && sameFraming(this.flight.to, to)) return
    const from = this.framingAt(clock)
    const { delay, duration } = cameraTiming(movement, {
      samePlace: sameFraming(from, to),
      flying,
    })
    if (duration === 0) {
      this.current = to
      this.flight = null
    } else {
      const lift = this.liftAt(clock, from)
      this.current = from
      const start = clock + delay
      const ahead = TIMES[movement].cameraHeight
      const height =
        ahead === undefined
          ? { start, duration }
          : { start: clock + ahead.delay, duration: ahead.duration }
      this.flight = { from, to, start, duration, height, lift }
    }
  }

  /** Ends a flight whose time is over. */
  land(clock: number): void {
    if (this.flight !== null && clock >= ends(this.flight)) this.arrive()
  }

  /** Puts the camera at its destination, however far the flight has come (design 11.4). */
  finish(): void {
    this.arrive()
    for (const number of Object.values(this.turned)) number.finish()
  }

  private arrive(): void {
    if (this.flight === null) return
    this.current = this.flight.to
    this.flight = null
  }

  /** Puts `camera` where the path is at this moment, and says where that is. */
  place(camera: THREE.PerspectiveCamera, { size, free, clock, reducedMotion }: Moment): Pose {
    this.view = { size, free }
    const pose = this.poseAt(clock, size, free)
    // At rest it drifts a little around and up and down, unless motion is reduced (design 10.3).
    const drift = reducedMotion || this.flight !== null ? 0 : 1
    const azimuth =
      pose.azimuth +
      this.turned.azimuth.at(clock) +
      drift * DRIFT.azimuth * Math.sin((clock * Math.PI * 2) / DRIFT.azimuthSeconds)
    const polar =
      pose.polar +
      this.turned.polar.at(clock) +
      drift * DRIFT.polar * Math.sin((clock * Math.PI * 2) / DRIFT.polarSeconds)
    const { target } = pose
    const distance = pose.distance * this.turned.distance.at(clock)
    camera.position.set(
      target.x + distance * Math.sin(polar) * Math.sin(azimuth),
      target.y + distance * Math.cos(polar),
      target.z + distance * Math.sin(polar) * Math.cos(azimuth),
    )
    camera.lookAt(target)
    // The target is drawn in the middle of the free area: a shifted projection, not a turned
    // camera (design 10.1).
    // The middle of the free area depends on the free area only, not on the framing's box.
    const { centre } = fit(size, free, this.current.box)
    camera.aspect = size.width / size.height
    camera.setViewOffset(
      size.width,
      size.height,
      size.width / 2 - centre.x,
      size.height / 2 - centre.y,
      size.width,
      size.height,
    )
    camera.updateMatrixWorld()
    return { target, azimuth, polar, distance }
  }

  /** Every change of view brings the camera back to the path as it moves (design 5). */
  private straighten(span: Span, clock: number): void {
    const { azimuth, polar, distance } = this.turned
    for (const [number, straight] of [
      [azimuth, 0],
      [polar, 0],
      [distance, 1],
    ] as const)
      if (number.heading !== straight) number.move(clock, { to: straight, ...span })
  }

  /** Where the camera is now: the flight's point at this moment, or where it rests. */
  private poseAt(seconds: number, size: Size, free: Insets): Pose {
    if (this.flight === null) return poseOf(this.current, size, free)
    const eased = filmEase(progress(this.flight, seconds))
    const easedHeight = filmEase(progress(this.flight.height, seconds))
    const from = poseOf(this.flight.from, size, free)
    const to = poseOf(this.flight.to, size, free)
    // Half-way it rises away, like a crane (design 10.3).
    const t = progress(this.flight, seconds)
    const crane = CRANE_RISE * Math.min(from.distance, to.distance) * 4 * t * (1 - t)
    const rise = Math.max(crane, this.flight.lift * (1 - eased))
    const { y } = from.target
    return {
      target: from.target.lerp(to.target, eased).setY(between(y, to.target.y, easedHeight)),
      azimuth: from.azimuth + shortestTurn(from.azimuth, to.azimuth) * eased,
      polar: between(from.polar, to.polar, eased),
      distance: between(from.distance, to.distance, easedHeight) + rise,
    }
  }

  /** How much farther away than `framing` the camera stands now, flying; 0 at rest. */
  private liftAt(seconds: number, framing: Framing): number {
    if (this.flight === null || this.view === null) return 0
    const { size, free } = this.view
    return this.poseAt(seconds, size, free).distance - poseOf(framing, size, free).distance
  }

  /** A framing that the flight passes through now, to fly on from (design 5). */
  private framingAt(seconds: number): Framing {
    if (this.flight === null) return this.current
    const { from, to, height } = this.flight
    const eased = filmEase(progress(this.flight, seconds))
    const easedHeight = filmEase(progress(height, seconds))
    return {
      target: {
        x: between(from.target.x, to.target.x, eased),
        y: between(from.target.y, to.target.y, easedHeight),
        z: between(from.target.z, to.target.z, eased),
      },
      box: {
        width: between(from.box.width, to.box.width, easedHeight),
        height: between(from.box.height, to.box.height, easedHeight),
      },
      azimuth: from.azimuth + shortestTurn(from.azimuth, to.azimuth) * eased,
      polar: between(from.polar, to.polar, eased),
    }
  }
}
