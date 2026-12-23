// The scene (design 17.2): everything three.js, behind the one interface the page knows. It draws
// the space (sky, ground, dust, light and film in both themes) and the pieces that are built so far:
// the Queen, closed. A step whose piece is not built yet shows the empty space, framed where its
// piece will stand, so the page can grow piece by piece. The camera frames the box of each view by
// the fit rule of design 10.1, in the free area the page gives it.
import * as THREE from 'three'
import { FIELD_OF_VIEW, fit, type Size } from '../fit.ts'
import {
  SceneUnsupportedError,
  type CreateScene,
  type HowItWorksScene,
  type Insets,
  type SceneOptions,
  type SceneView,
} from '../sceneContract.ts'
import { stepIndex, stepAt, WHOLE_IDS, type How, type WholeId } from '../tour.ts'
import { LOOKS } from './colours.ts'
import { Film } from './film.ts'
import { FRAMINGS, PLACES, type Framing } from './framings.ts'
import { Piece } from './piece.ts'
import { SHAPES } from './profiles.ts'
import { Space } from './space.ts'

/** The pixel ratio of full quality (design 14.1). */
const MAX_PIXEL_RATIO = 2
/** The shadow map of full quality (design 14.1). */
const SHADOW_MAP = 2048
/** How long a card takes to slide in, and the picture to make room for it (design 4.3, 7.1). */
const CARD_SECONDS = 0.52
/** A piece comes and goes by a plain opacity fade of 0.6 s (design 9). */
const FADE_SECONDS = 0.6
/** Where a label stands (design 4.5): right of the piece's axis as the camera sees it, and up. */
const LABEL_RIGHT = 2.3
const LABEL_UP = 0.9
/** The closest a label comes to the window's edge, in CSS pixels. */
const LABEL_MARGIN = 18
/** Below this opacity a label is not there at all; below the second it cannot be pressed. */
const LABEL_SHOWN = 0.01
const LABEL_PRESSABLE = 0.2

/** Where the camera is: what it looks at, from which direction, and how far away. */
interface Pose {
  target: THREE.Vector3
  azimuth: number
  polar: number
  distance: number
}

/** A number on its way from one value to another, on the scene's clock. */
interface Tween<Value> {
  from: Value
  to: Value
  /** Seconds of the scene's clock. */
  start: number
  duration: number
}

/** How far along a tween is at `seconds`: 0 before it starts, 1 once it is done. */
function progress(tween: Tween<unknown>, seconds: number): number {
  if (tween.duration <= 0) return 1
  return Math.min(Math.max((seconds - tween.start) / tween.duration, 0), 1)
}

function ends(tween: Tween<unknown> | null): number {
  return tween === null ? -Infinity : tween.start + tween.duration
}

function wholeOf(view: SceneView): WholeId {
  return stepAt(stepIndex(view.step) ?? 0).whole
}

/** The framing of a view: so far every step of a piece shows it closed (design 10.2). */
function framingOf(view: SceneView): Framing {
  return FRAMINGS.closed(wholeOf(view))
}

/** `value` kept between `low` and `high`, at least {@link LABEL_MARGIN} inside both. */
function within(value: number, low: number, high: number): number {
  return Math.max(low + LABEL_MARGIN, Math.min(value, high - LABEL_MARGIN))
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

/** How long the camera takes, and when it starts, for each way of getting there (design 11.3). */
function cameraTiming(how: How, samePlace: boolean): { delay: number; duration: number } {
  if (how === 'jump' || samePlace) return { delay: 0, duration: 0 }
  if (how === 'settle') return { delay: 0, duration: 2 }
  // Last station → next piece: the camera flies from 0.8 to 4.0.
  return { delay: 0.8, duration: 3.2 }
}

/**
 * When a piece starts to fade in or out (design 11.3): on the way to the next piece it appears from
 * 1.0 and the old one goes from 3.4; settling to a step, everything is in its final state by 1.4.
 */
function fadeDelay(how: How, appearing: boolean): number {
  if (how === 'travel') return appearing ? 1 : 3.4
  return appearing ? 0.8 : 0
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

/** A built piece, with how visible it is. */
interface Shown {
  piece: Piece
  opacity: Tween<number> | null
  /** Its opacity while nothing moves it. */
  resting: number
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
  const camera = new THREE.PerspectiveCamera(
    FIELD_OF_VIEW,
    window.innerWidth / window.innerHeight,
    0.1,
    400,
  )
  const space = new Space(scene, renderer)
  space.castShadows(renderer, SHADOW_MAP)
  const film = new Film(renderer, scene, camera)
  film.setSize(window.innerWidth, window.innerHeight)

  // The pieces that are built: only the Queen so far. None is drawn until a step shows it.
  const pieces = new Map<WholeId, Shown>()
  for (const whole of WHOLE_IDS) {
    const shape = SHAPES[whole]
    if (shape === undefined) continue
    const place = PLACES[whole]
    // Each entry gate faces the piece its channel comes from (design 8.3).
    const entries = shape.entriesFrom.map((from) => ({
      x: PLACES[from].x - place.x,
      z: PLACES[from].z - place.z,
    }))
    const piece = new Piece({ shape, entries })
    piece.group.position.set(place.x, 0, place.z)
    piece.setOpacity(0)
    scene.add(piece.group)
    pieces.set(whole, { piece, opacity: null, resting: 0 })
  }

  let reducedMotion = options.reducedMotion
  /** The scene's clock in seconds; it stands still under reduced motion and in a hidden tab. */
  let clock = 0
  let last = performance.now()
  let frame = 0
  /** Something changed that a still picture must show: drawn on the next frame. */
  let dirty = true
  let disposed = false
  /** The window, in CSS pixels. */
  let size: Size = { width: window.innerWidth, height: window.innerHeight }

  /** The free area (design 10.1), and the window it was given for. */
  let insets: Tween<Insets> = {
    from: options.insets,
    to: options.insets,
    start: 0,
    duration: 0,
  }
  let insetsFor: Size = size

  let current: Framing = framingOf({ step: 'position-start', mode: 'step' })
  let flight: Tween<Framing> | null = null
  /** The view the picture is heading to; it is announced once the picture rests. */
  let heading: SceneView | null = null
  /** Whether the page has yet to hear that the picture rests at `heading`. */
  let restPending = false

  function setTheme(theme: SceneOptions['theme']): void {
    const look = LOOKS[theme]
    space.setLook(look)
    film.setLook(look)
    for (const { piece } of pieces.values()) piece.setLook(look)
    dirty = true
  }
  setTheme(options.theme)

  /** The free area at this moment: it eases over as a card opens or closes. */
  function insetsAt(seconds: number): Insets {
    const t = filmEase(progress(insets, seconds))
    const { from, to } = insets
    return {
      left: from.left + (to.left - from.left) * t,
      right: from.right + (to.right - from.right) * t,
      top: from.top + (to.top - from.top) * t,
      bottom: from.bottom + (to.bottom - from.bottom) * t,
    }
  }

  function poseOf(framing: Framing, free: Insets): Pose {
    const { x, y, z } = framing.target
    return {
      target: new THREE.Vector3(x, y, z),
      azimuth: framing.azimuth,
      polar: framing.polar,
      distance: fit(size, free, framing.box).distance,
    }
  }

  /** Where the camera is now: the flight's point at this moment, or where it rests. */
  function poseAt(seconds: number, free: Insets): Pose {
    if (flight === null) return poseOf(current, free)
    const eased = filmEase(progress(flight, seconds))
    const from = poseOf(flight.from, free)
    const to = poseOf(flight.to, free)
    // Half-way it rises away by 12% of the smaller distance, like a crane (design 10.3).
    const t = progress(flight, seconds)
    const crane = 0.12 * Math.min(from.distance, to.distance) * 4 * t * (1 - t)
    return {
      target: from.target.lerp(to.target, eased),
      azimuth: from.azimuth + shortestTurn(from.azimuth, to.azimuth) * eased,
      polar: from.polar + (to.polar - from.polar) * eased,
      distance: from.distance + (to.distance - from.distance) * eased + crane,
    }
  }

  /** A framing that the flight passes through now, to fly on from (design 5). */
  function framingNow(seconds: number): Framing {
    if (flight === null) return current
    const eased = filmEase(progress(flight, seconds))
    const { from, to } = flight
    return {
      target: {
        x: from.target.x + (to.target.x - from.target.x) * eased,
        y: from.target.y + (to.target.y - from.target.y) * eased,
        z: from.target.z + (to.target.z - from.target.z) * eased,
      },
      box: {
        width: from.box.width + (to.box.width - from.box.width) * eased,
        height: from.box.height + (to.box.height - from.box.height) * eased,
      },
      azimuth: from.azimuth + shortestTurn(from.azimuth, to.azimuth) * eased,
      polar: from.polar + (to.polar - from.polar) * eased,
    }
  }

  function opacityOf(shown: Shown, seconds: number): number {
    if (shown.opacity === null) return shown.resting
    const t = progress(shown.opacity, seconds)
    return shown.opacity.from + (shown.opacity.to - shown.opacity.from) * t
  }

  /** Whether anything is still on its way at `seconds`. */
  function busy(seconds: number): boolean {
    let end = Math.max(ends(flight), ends(insets))
    for (const shown of pieces.values()) end = Math.max(end, ends(shown.opacity))
    return seconds < end
  }

  function place(pose: Pose, free: Insets): void {
    // At rest it drifts a little around and up and down, unless motion is reduced (design 10.3).
    const drift = reducedMotion || flight !== null ? 0 : 1
    const azimuth = pose.azimuth + drift * 0.012 * Math.sin((clock * Math.PI * 2) / 57)
    const polar = pose.polar + drift * 0.006 * Math.sin((clock * Math.PI * 2) / 37)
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
    const { centre } = fit(size, free, current.box)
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
    space.follow(target, azimuth, distance)
  }

  /** The pieces at this moment, and the pool of light under the most visible one. */
  function showPieces(seconds: number): void {
    let strongest: { whole: WholeId; opacity: number } | null = null
    for (const [whole, shown] of pieces) {
      const opacity = opacityOf(shown, seconds)
      if (shown.opacity !== null && seconds >= ends(shown.opacity)) {
        shown.resting = shown.opacity.to
        shown.opacity = null
      }
      shown.piece.setOpacity(opacity)
      if (strongest === null || opacity > strongest.opacity) strongest = { whole, opacity }
    }
    if (strongest !== null) {
      const { x, z } = PLACES[strongest.whole]
      space.setPiece(x, z, strongest.opacity)
    }
  }

  /** Label sizes, measured once per element and window size: reading them costs a layout. */
  let boxes = new WeakMap<HTMLElement, Size>()
  const right = new THREE.Vector3()
  const anchor = new THREE.Vector3()

  /**
   * Places each label the page wrote beside its piece (design 4.5): 2.3 units right of the piece's
   * axis as the camera sees it, 0.9 above its floor, never closer than 18px to the window's edge,
   * and as visible as its piece. A label of a piece that is not built stays hidden.
   */
  function placeLabels(seconds: number): void {
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    for (const element of options.labels.querySelectorAll<HTMLElement>('[data-whole]')) {
      const whole = WHOLE_IDS.find((id) => id === element.dataset.whole)
      const shown = whole === undefined ? undefined : pieces.get(whole)
      if (whole === undefined || shown === undefined) {
        element.style.visibility = 'hidden'
        continue
      }
      const placeOf = PLACES[whole]
      anchor.set(placeOf.x, LABEL_UP, placeOf.z).addScaledVector(right, LABEL_RIGHT).project(camera)
      let box = boxes.get(element)
      if (box === undefined) {
        box = { width: element.offsetWidth, height: element.offsetHeight }
        boxes.set(element, box)
      }
      // The label's line points at the anchor, 40px below the label's top (its `-mt-10`).
      const x = within(((anchor.x + 1) / 2) * size.width, 0, size.width - box.width)
      const y = within(((1 - anchor.y) / 2) * size.height, 40, size.height - box.height + 40)
      const opacity = anchor.z > 1 ? 0 : opacityOf(shown, seconds)
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      element.style.opacity = opacity.toFixed(3)
      // A label that is not there is out of the tab order and the accessibility tree too.
      element.style.visibility = opacity > LABEL_SHOWN ? 'visible' : 'hidden'
      element.style.pointerEvents = opacity > LABEL_PRESSABLE ? 'auto' : 'none'
    }
  }

  let wasBusy = false
  function tick(now: number): void {
    frame = 0
    if (disposed) return
    const seconds = Math.min((now - last) / 1000, 0.1)
    last = now
    if (!reducedMotion || busy(clock)) clock += seconds

    if (flight !== null && clock >= ends(flight)) {
      current = flight.to
      flight = null
    }
    const moving = busy(clock)
    // The last frame of a movement is drawn too, in its final state.
    if (wasBusy && !moving) dirty = true
    wasBusy = moving
    if (moving || !reducedMotion || dirty) {
      const free = insetsAt(clock)
      showPieces(clock)
      place(poseAt(clock, free), free)
      placeLabels(clock)
      space.setTime(reducedMotion ? 0 : clock)
      film.render(reducedMotion ? 0 : clock)
      dirty = false
      if (restPending && !moving && heading !== null) {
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
    size = { width: window.innerWidth, height: window.innerHeight }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO))
    renderer.setSize(size.width, size.height, false)
    film.setSize(size.width, size.height)
    space.setPixelRatio(renderer.getPixelRatio())
    boxes = new WeakMap()
    dirty = true
    schedule()
  }

  // Fonts arrive late (design 22): the labels are measured again once they are there.
  void document.fonts.ready.then(() => {
    boxes = new WeakMap()
    dirty = true
    schedule()
  })

  window.addEventListener('resize', onResize)
  document.addEventListener('visibilitychange', onVisibility)
  schedule()

  return {
    show(view, how) {
      const to = framingOf(view)
      const from = framingNow(clock)
      const samePlace =
        Math.hypot(
          from.target.x - to.target.x,
          from.target.y - to.target.y,
          from.target.z - to.target.z,
        ) < 1e-6
      const { delay, duration } = cameraTiming(how, samePlace)
      heading = view
      restPending = true
      if (duration === 0) {
        current = to
        flight = null
      } else {
        // A new step while something moves: the camera flies on from where it is (design 5).
        current = from
        flight = { from, to, start: clock + delay, duration }
      }

      // Only the piece of the step is drawn; the others fade away or stay away (design 9).
      const whole = wholeOf(view)
      for (const [id, shown] of pieces) {
        const target = id === whole ? 1 : 0
        const now = opacityOf(shown, clock)
        const bound = shown.opacity?.to ?? shown.resting
        if (target === bound) continue
        if (how === 'jump') {
          shown.opacity = null
          shown.resting = target
          continue
        }
        const appearing = target > now
        shown.opacity = {
          from: now,
          to: target,
          start: clock + fadeDelay(how, appearing),
          duration: FADE_SECONDS,
        }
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
    setReducedMotion(reduced) {
      reducedMotion = reduced
      dirty = true
      schedule()
    },
    setInsets(next) {
      // The picture makes room for a card as it slides in; a new window size is framed at once
      // (design 7.1, 14.3).
      const resized = insetsFor.width !== size.width || insetsFor.height !== size.height
      insetsFor = size
      const now = insetsAt(clock)
      const same =
        now.left === next.left &&
        now.right === next.right &&
        now.top === next.top &&
        now.bottom === next.bottom
      insets = {
        from: now,
        to: next,
        start: clock,
        duration: resized || reducedMotion || same ? 0 : CARD_SECONDS,
      }
      dirty = true
      schedule()
    },
    dispose() {
      if (disposed) return
      disposed = true
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
      film.dispose()
      space.dispose()
      for (const { piece } of pieces.values()) piece.dispose()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          // `instanceof` leaves the type arguments `any`; the annotation gives three.js's defaults.
          const drawn: THREE.Mesh | THREE.Points = object
          drawn.geometry.dispose()
          const materials = [drawn.material].flat()
          for (const material of materials) material.dispose()
        }
      })
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
