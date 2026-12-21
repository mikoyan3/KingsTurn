// The scene (design 17.2): everything three.js, behind the one interface the page knows. So far it
// draws the space: sky, ground, dust, light and film in both themes. A step whose piece is not
// built yet shows the empty space, framed where its piece will stand, so the page can grow piece by
// piece; the pieces, the point and the fit rule of design 10.1 come with their own tickets.
import * as THREE from 'three'
import {
  SceneUnsupportedError,
  type CreateScene,
  type HowItWorksScene,
  type SceneOptions,
  type SceneView,
} from '../sceneContract.ts'
import { stepIndex, stepAt, type How, type WholeId } from '../tour.ts'
import { LOOKS } from './colours.ts'
import { Film } from './film.ts'
import { Space } from './space.ts'

/** Where each piece stands and how tall it is closed (design 8.1). */
const PLACES: Readonly<Record<WholeId, { x: number; z: number; height: number }>> = {
  position: { x: -13.5, z: 2, height: 3.7 },
  setup: { x: -8.1, z: 0.7, height: 5.12 },
  model: { x: -2.7, z: 0, height: 5.83 },
  tools: { x: 2.7, z: 0, height: 4.75 },
  rules: { x: 8.1, z: 0.7, height: 4.5 },
  referee: { x: 13.5, z: 2, height: 6.62 },
}

/** The pixel ratio of full quality (design 14.1). */
const MAX_PIXEL_RATIO = 2
/**
 * How far the camera stands from a closed piece until the fit rule of design 10.1 sets it from the
 * window (the prototype's "closedHero" distance); the Queen's ticket replaces it.
 */
const CLOSED_DISTANCE = 19.5

interface Framing {
  target: THREE.Vector3
  azimuth: number
  polar: number
  distance: number
}

/** The "Closed" framing of design 10.2: the piece seen a little from the left, at half its height. */
function closedFraming(whole: WholeId): Framing {
  const place = PLACES[whole]
  return {
    target: new THREE.Vector3(place.x, place.height / 2, place.z),
    azimuth: -0.5,
    polar: 1.6,
    distance: CLOSED_DISTANCE,
  }
}

function framingOf(view: SceneView): Framing {
  const index = stepIndex(view.step)
  return closedFraming(stepAt(index ?? 0).whole)
}

/** The film ease: smoothstep applied twice (design 10.3). */
function filmEase(t: number): number {
  const once = t * t * (3 - 2 * t)
  return once * once * (3 - 2 * once)
}

/** The shorter way round from one angle to another. */
function shortestTurn(from: number, to: number): number {
  const turn = (((to - from) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)
  return turn - Math.PI
}

interface Flight {
  from: Framing
  to: Framing
  /** Seconds of the scene's clock. */
  start: number
  duration: number
}

/** How long the camera takes, and when it starts, for each way of getting there (design 11.3). */
function timing(how: How, samePlace: boolean): { delay: number; duration: number } {
  if (how === 'jump' || samePlace) return { delay: 0, duration: 0 }
  if (how === 'settle') return { delay: 0, duration: 2 }
  // Last station → next piece: the camera flies from 0.8 to 4.0.
  return { delay: 0.8, duration: 3.2 }
}

export const createScene: CreateScene = (options: SceneOptions): HowItWorksScene => {
  const { canvas, on } = options
  // The check for WebGL 2 sits behind the factory (#296): a browser without it, and jsdom, get
  // the text-only page with its own line (design 3.5).
  if (typeof WebGL2RenderingContext === 'undefined') throw new SceneUnsupportedError()
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    stencil: false,
    powerPreference: 'high-performance',
  })
  if (context === null) throw new SceneUnsupportedError()

  const renderer = new THREE.WebGLRenderer({ canvas, context })
  try {
    return build(renderer, options, on)
  } catch (error) {
    renderer.dispose()
    renderer.forceContextLoss()
    throw error
  }
}

function build(
  renderer: THREE.WebGLRenderer,
  options: SceneOptions,
  on: SceneOptions['on'],
): HowItWorksScene {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO))
  renderer.setSize(window.innerWidth, window.innerHeight, false)
  renderer.toneMapping = THREE.NeutralToneMapping

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 400)
  const space = new Space(scene, renderer)
  const film = new Film(renderer, scene, camera)
  film.setSize(window.innerWidth, window.innerHeight)

  let reducedMotion = options.reducedMotion
  /** The scene's clock in seconds; it stands still under reduced motion and in a hidden tab. */
  let clock = 0
  let last = performance.now()
  let frame = 0
  /** Something changed that a still picture must show: drawn on the next frame. */
  let dirty = true
  let disposed = false

  let current: Framing = framingOf({ step: 'position-start', mode: 'step' })
  let flight: Flight | null = null
  /** The view the picture is heading to; it is announced once the picture rests. */
  let heading: SceneView | null = null
  /** Whether the next drawn frame shows the view at rest: then the page hears `rest`. */
  let restPending = false

  function setTheme(theme: SceneOptions['theme']): void {
    const look = LOOKS[theme]
    space.setLook(look)
    film.setLook(look)
    dirty = true
  }
  setTheme(options.theme)

  /** Where the camera is now: the flight's point at this moment, or where it rests. */
  function framingAt(seconds: number): Framing {
    if (flight === null) return current
    const t = Math.min(Math.max((seconds - flight.start) / flight.duration, 0), 1)
    const eased = filmEase(t)
    const { from, to } = flight
    // Half-way it rises away by 12% of the smaller distance, like a crane (design 10.3).
    const crane = 0.12 * Math.min(from.distance, to.distance) * 4 * t * (1 - t)
    return {
      target: from.target.clone().lerp(to.target, eased),
      azimuth: from.azimuth + shortestTurn(from.azimuth, to.azimuth) * eased,
      polar: from.polar + (to.polar - from.polar) * eased,
      distance: from.distance + (to.distance - from.distance) * eased + crane,
    }
  }

  function place(framing: Framing): void {
    // At rest it drifts a little around and up and down, unless motion is reduced (design 10.3).
    const drift = reducedMotion || flight !== null ? 0 : 1
    const azimuth = framing.azimuth + drift * 0.012 * Math.sin((clock * Math.PI * 2) / 57)
    const polar = framing.polar + drift * 0.006 * Math.sin((clock * Math.PI * 2) / 37)
    const { target, distance } = framing
    camera.position.set(
      target.x + distance * Math.sin(polar) * Math.sin(azimuth),
      target.y + distance * Math.cos(polar),
      target.z + distance * Math.sin(polar) * Math.cos(azimuth),
    )
    camera.lookAt(target)
    space.follow(target, azimuth, distance)
  }

  function tick(now: number): void {
    frame = 0
    if (disposed) return
    const seconds = Math.min((now - last) / 1000, 0.1)
    last = now
    if (!reducedMotion) clock += seconds
    else if (flight !== null) clock += seconds

    if (flight !== null && clock >= flight.start + flight.duration) {
      current = flight.to
      flight = null
      restPending = true
      dirty = true
    }
    const moving = flight !== null || !reducedMotion
    if (moving || dirty) {
      place(framingAt(clock))
      space.setTime(reducedMotion ? 0 : clock)
      film.render(reducedMotion ? 0 : clock)
      dirty = false
      if (restPending && heading !== null) {
        restPending = false
        on.rest(heading)
      }
    }
    schedule()
  }

  /** Asks for the next frame, unless the tab is hidden: then the scene stops drawing (design 14.3). */
  function schedule(): void {
    if (disposed || frame !== 0 || document.hidden) return
    frame = requestAnimationFrame(tick)
  }

  function onVisibility(): void {
    if (document.hidden) {
      cancelAnimationFrame(frame)
      frame = 0
      return
    }
    last = performance.now()
    dirty = true
    schedule()
  }

  /** Resizing keeps the step and frames it again, without an animation (design 14.3). */
  function onResize(): void {
    const width = window.innerWidth
    const height = window.innerHeight
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    film.setSize(width, height)
    space.setPixelRatio(renderer.getPixelRatio())
    dirty = true
  }

  window.addEventListener('resize', onResize)
  document.addEventListener('visibilitychange', onVisibility)
  schedule()

  return {
    show(view, how) {
      const to = framingOf(view)
      const from = framingAt(clock)
      const { delay, duration } = timing(how, from.target.distanceTo(to.target) < 1e-6)
      heading = view
      if (duration === 0) {
        current = to
        flight = null
        restPending = true
      } else {
        // A new step while something moves: the camera flies on from where it is (design 5).
        flight = { from, to, start: clock + delay, duration }
        current = from
        restPending = false
      }
      dirty = true
      schedule()
    },
    open(done) {
      // The opening sequence comes with its own ticket; until then the first step shows at once.
      done()
      return () => {}
    },
    setTheme,
    setQuality() {
      // The lighter mode comes with its own ticket (design 14.1).
    },
    setReducedMotion(on) {
      reducedMotion = on
      dirty = true
    },
    setInsets() {
      // The fit rule of design 10.1 reads the free area; it comes with the first piece.
      dirty = true
    },
    dispose() {
      if (disposed) return
      disposed = true
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
      film.dispose()
      space.dispose()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          ;(object.geometry as THREE.BufferGeometry).dispose()
          const materials: THREE.Material[] = [object.material as THREE.Material].flat()
          for (const material of materials) material.dispose()
        }
      })
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
