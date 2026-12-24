// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The camera's path (design 10): the framing it rests at or its flight to the next one, and the
// pose that puts on the three.js camera.
import * as THREE from 'three'
import { fit, type Size } from '../fit.ts'
import type { Insets } from '../sceneContract.ts'
import type { How } from '../tour.ts'
import type { Framing } from './framings.ts'
import { between, ends, filmEase, progress, shortestTurn, type Tween } from './motion.ts'

/** How far the resting camera drifts each way, in radians, and how long one round takes (design 10.3). */
const DRIFT = { azimuth: 0.012, azimuthSeconds: 57, polar: 0.006, polarSeconds: 37 }
/** How high the camera rises half-way through a flight, as a share of the smaller distance. */
const CRANE_RISE = 0.12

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

/** How long the camera takes, and when it starts, for each way of getting there (design 11.3). */
function cameraTiming(how: How, samePlace: boolean): { delay: number; duration: number } {
  const atOnce = { delay: 0, duration: 0 }
  if (samePlace) return atOnce
  switch (how) {
    case 'jump':
      return atOnce
    case 'settle':
      return { delay: 0, duration: 2 }
    case 'travel':
      // Last station → next piece: the camera flies from 0.8 to 4.0.
      return { delay: 0.8, duration: 3.2 }
  }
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

export class CameraFlight {
  /** Where the camera rests; during a flight, where it took off. */
  private current: Framing
  private flight: Tween<Framing> | null = null

  constructor(first: Framing) {
    this.current = first
  }

  /** When the flight under way is over, on the scene's clock; `-Infinity` while it rests. */
  get ends(): number {
    return ends(this.flight)
  }

  /**
   * Sends the camera to `to`: at once, or by a flight. One already under way is not finished first:
   * the camera flies on from where it is (design 5).
   */
  flyTo(to: Framing, how: How, clock: number): void {
    const from = this.framingAt(clock)
    const samePlace =
      Math.hypot(
        from.target.x - to.target.x,
        from.target.y - to.target.y,
        from.target.z - to.target.z,
      ) < 1e-6
    const { delay, duration } = cameraTiming(how, samePlace)
    if (duration === 0) {
      this.current = to
      this.flight = null
    } else {
      this.current = from
      this.flight = { from, to, start: clock + delay, duration }
    }
  }

  /** Ends a flight whose time is over. */
  land(clock: number): void {
    if (this.flight !== null && clock >= ends(this.flight)) {
      this.current = this.flight.to
      this.flight = null
    }
  }

  /** Puts `camera` where the path is at this moment, and says where that is. */
  place(camera: THREE.PerspectiveCamera, { size, free, clock, reducedMotion }: Moment): Pose {
    const pose = this.poseAt(clock, size, free)
    // At rest it drifts a little around and up and down, unless motion is reduced (design 10.3).
    const drift = reducedMotion || this.flight !== null ? 0 : 1
    const azimuth =
      pose.azimuth + drift * DRIFT.azimuth * Math.sin((clock * Math.PI * 2) / DRIFT.azimuthSeconds)
    const polar =
      pose.polar + drift * DRIFT.polar * Math.sin((clock * Math.PI * 2) / DRIFT.polarSeconds)
    const { target, distance } = pose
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

  /** Where the camera is now: the flight's point at this moment, or where it rests. */
  private poseAt(seconds: number, size: Size, free: Insets): Pose {
    if (this.flight === null) return poseOf(this.current, size, free)
    const eased = filmEase(progress(this.flight, seconds))
    const from = poseOf(this.flight.from, size, free)
    const to = poseOf(this.flight.to, size, free)
    // Half-way it rises away, like a crane (design 10.3).
    const t = progress(this.flight, seconds)
    const crane = CRANE_RISE * Math.min(from.distance, to.distance) * 4 * t * (1 - t)
    return {
      target: from.target.lerp(to.target, eased),
      azimuth: from.azimuth + shortestTurn(from.azimuth, to.azimuth) * eased,
      polar: between(from.polar, to.polar, eased),
      distance: between(from.distance, to.distance, eased) + crane,
    }
  }

  /** A framing that the flight passes through now, to fly on from (design 5). */
  private framingAt(seconds: number): Framing {
    if (this.flight === null) return this.current
    const eased = filmEase(progress(this.flight, seconds))
    const { from, to } = this.flight
    return {
      target: {
        x: between(from.target.x, to.target.x, eased),
        y: between(from.target.y, to.target.y, eased),
        z: between(from.target.z, to.target.z, eased),
      },
      box: {
        width: between(from.box.width, to.box.width, eased),
        height: between(from.box.height, to.box.height, eased),
      },
      azimuth: from.azimuth + shortestTurn(from.azimuth, to.azimuth) * eased,
      polar: between(from.polar, to.polar, eased),
    }
  }
}
