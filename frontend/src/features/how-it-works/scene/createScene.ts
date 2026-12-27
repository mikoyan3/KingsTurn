// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The scene (design 17.2): everything three.js, behind the one interface the page knows. It draws
// the space (sky, ground, dust, light and film in both themes) and the six pieces, closed and open with the
// work in their gaps, and the channels between them. The camera frames the box of each view by the fit
// rule of design 10.1, in the free area the page gives it.
// This module owns the renderer, the scene's clock, the frame loop and the window's listeners; what a
// view shows (`views.ts`), the times of a movement (`movement.ts`), the camera's path, the
// pieces, the channels, the plates, the Queen's stations, the point, the labels and what the reader does
// on the picture (`touch.ts`) each have a module of their own. What is left stays one file, because all of it reads
// and changes the same clock.
import * as THREE from 'three'
import { POWER_PREFERENCE } from '../adapter.ts'
import { betweenInsets, FIELD_OF_VIEW, type Size } from '../fit.ts'
import { gameOverSeconds } from '../gameEnd.ts'
import { WHOLE_IDS, cardOfWhole, type CardId } from '../tour.ts'
import {
  SceneUnsupportedError,
  type CreateScene,
  type HowItWorksScene,
  type Insets,
  type OpeningPhase,
  type SceneOptions,
  type SceneView,
} from '../sceneContract.ts'
import { BuiltPieces } from './builtPieces.ts'
import { CameraFlight } from './cameraFlight.ts'
import { Channels } from './channels.ts'
import { LOOKS } from './colours.ts'
import { ContextWatch } from './contextWatch.ts'
import { Film } from './film.ts'
import { FRAMINGS } from './framings.ts'
import { Labels } from './labels.ts'
import { LightPoint } from './lightPoint.ts'
import { ends, filmEase, progress, type Tween } from './motion.ts'
import { movementOf, type Movement } from './movement.ts'
import { OPENING_SECONDS, openingGlow, openingPhase, openingStart } from './opening.ts'
import { partAt } from './picking.ts'
import { Plates } from './plates.ts'
import { PointWay } from './pointWay.ts'
import { QUALITIES } from './qualities.ts'
import { QueenStations } from './queenStations.ts'
import { Space } from './space.ts'
import { SpeedWatch } from './speedWatch.ts'
import { stationHeight } from './stations.ts'
import { Touch } from './touch.ts'
import { restingOf } from './views.ts'

/** The nearest and the farthest the camera sees, in scene units. */
const CAMERA_NEAR = 0.1
const CAMERA_FAR = 400
/** How long a card takes to slide in, and the picture to make room for it (design 4.3, 7.1). */
const CARD_SECONDS = 0.52
/** The most one frame moves the scene's clock on, so that nothing jumps after a stall. */
const LONGEST_FRAME_SECONDS = 0.1

export const createScene: CreateScene = (options: SceneOptions): HowItWorksScene => {
  const { canvas } = options
  // The check for WebGL 2 sits behind the factory (#296): a browser without it, and jsdom, get
  // the text-only page with its own line (design 3.5).
  if (typeof WebGL2RenderingContext === 'undefined') throw new SceneUnsupportedError()
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    stencil: false,
    powerPreference: POWER_PREFERENCE,
  })
  if (context === null) throw new SceneUnsupportedError()

  const renderer = new THREE.WebGLRenderer({ canvas, context })
  try {
    return build(renderer, options)
  } catch (error) {
    renderer.dispose()
    renderer.forceContextLoss()
    throw error
  }
}

/** The view the opening sequence ends at. */
const FIRST_VIEW: SceneView = { step: 'position-start', mode: 'step' }

/** The opening sequence while it plays. */
interface Opening {
  /** On the scene's clock. */
  start: number
  /** What the page was last told. */
  phase: OpeningPhase
  report: (phase: OpeningPhase | null) => void
}

/** Frees what a mesh or the dust holds on the graphics card. */
function disposeDrawn(drawn: THREE.Mesh | THREE.Points): void {
  // `instanceof` leaves the geometry and the material `any`: each is checked before it is used.
  const geometry: unknown = drawn.geometry
  const material: unknown = drawn.material
  if (geometry instanceof THREE.BufferGeometry) geometry.dispose()
  for (const one of [material].flat()) if (one instanceof THREE.Material) one.dispose()
}

/**
 * The scene on a renderer. It stays one long function because the frame loop, the listeners and the
 * interface all read and change the same state: the clock, the next frame and what must be drawn.
 */
function build(renderer: THREE.WebGLRenderer, options: SceneOptions): HowItWorksScene {
  const { on } = options
  renderer.toneMapping = THREE.NeutralToneMapping
  // Only the key light casts shadows, and only in full quality (design 14.1).
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(
    FIELD_OF_VIEW,
    window.innerWidth / window.innerHeight,
    CAMERA_NEAR,
    CAMERA_FAR,
  )
  const space = new Space(scene, renderer)
  const film = new Film(renderer, scene, camera)
  let quality = options.quality
  const pieces = new BuiltPieces(scene, { gameOverAt: gameOverSeconds(options.facts), quality })
  let look = LOOKS[options.theme]
  const stations = new QueenStations(scene, options, look)
  const plates = new Plates(scene, options, look)
  const channels = new Channels(scene, look)
  const labels = new Labels(options.labels)
  const point = new LightPoint(scene, look, renderer.getPixelRatio())
  const pointWay = new PointWay()
  /** What a click can hit, each with the card it opens (design 7.2). */
  const parts = new Map<THREE.Object3D, CardId>([
    ...pieces.parts,
    ...stations.parts,
    ...plates.parts,
    ...channels.parts,
    [point.hit, 'point'],
  ])

  let reducedMotion = options.reducedMotion
  /** The scene's clock in seconds; it stands still under reduced motion and in a hidden tab. */
  let clock = 0
  let last = performance.now()
  let frame = 0
  /** Something changed that a still picture must show: drawn on the next frame. */
  let dirty = true
  let disposed = false
  const speed = new SpeedWatch()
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

  const flight = new CameraFlight(restingOf(FIRST_VIEW).framing)
  /** The view the picture is heading to; it is announced once the picture rests. */
  let heading: SceneView | null = null
  /** Whether the page has yet to hear that the picture rests at `heading`. */
  let restPending = false
  /** The opening sequence, or `null` when it does not play. */
  let opening: Opening | null = null
  /** How many tokens of the answer the page was last told of in this view, or `null` for none yet. */
  let toldWritten: number | null = null

  const touch = new Touch({
    canvas: options.canvas,
    partAt: (place) => partAt(parts, place, { camera, size }),
    on: {
      turn: (across, down) => {
        flight.turn(across, down, clock)
        dirty = true
      },
      zoom: (down) => {
        flight.zoom(down, clock)
        touch.lookAgain()
        dirty = true
      },
      pick: (card) => {
        // Among all six a piece is entered instead of explained (design 5).
        const whole = WHOLE_IDS.find((id) => cardOfWhole(id) === card)
        if (heading?.mode === 'all' && whole !== undefined) on.enter(whole)
        else on.pick(card)
      },
      hover: (card, x, y) => {
        on.hover(card, x, y)
      },
    },
  })

  // A moment without the graphics context: the clock stands, and what is asked for meanwhile is drawn
  // once the context is back (design 14.3).
  const contextWatch = new ContextWatch(options.canvas, {
    restored: () => {
      space.renewEnvironment(renderer)
      prepare()
      wake()
    },
    gone: () => {
      on.lost()
    },
  })

  /** Sizes everything that is drawn into to the window and the quality. */
  function fitWindow(): void {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITIES[quality].maxPixelRatio))
    renderer.setSize(size.width, size.height, false)
    film.setSize(size.width, size.height)
    space.setPixelRatio(renderer.getPixelRatio())
    point.setPixelRatio(renderer.getPixelRatio())
  }

  function applyQuality(): void {
    space.setQuality(quality)
    film.setQuality(quality)
    pieces.setQuality(quality)
    fitWindow()
  }

  /**
   * Draws a picture with every plate, piece and channel in it, which the next frame replaces before the
   * reader sees it: drawn for the first time on the way to it, a plate held the camera's flight up for
   * 50 ms.
   */
  function prepare(): void {
    if (contextWatch.isLost) return
    plates.prepare()
    pieces.prepare()
    channels.prepare()
    film.render(0)
  }

  function applyLook(): void {
    space.setLook(look)
    film.setLook(look)
    pieces.setLook(look)
    channels.setLook(look)
    point.setLook(look)
    dirty = true
  }
  applyQuality()
  applyLook()
  prepare()

  /** The free area at this moment: it eases over as a card opens or closes. */
  function insetsAt(seconds: number): Insets {
    return betweenInsets(insets.from, insets.to, filmEase(progress(insets, seconds)))
  }

  /** Whether anything is still on its way at `seconds`. */
  function busy(seconds: number): boolean {
    const movers = [flight, pieces, channels, stations, plates, pointWay]
    const openingEnds = opening === null ? -Infinity : opening.start + OPENING_SECONDS
    return seconds < Math.max(ends(insets), openingEnds, ...movers.map((mover) => mover.ends))
  }

  /** Tells the page when the opening sequence comes to its next phase, or is over. */
  function tellOpening(): void {
    if (opening === null) return
    const { start, report } = opening
    const phase = openingPhase(clock - start)
    if (phase === opening.phase) return
    opening = phase === null ? null : { start, phase, report }
    report(phase)
  }

  /** Every part of the picture sets off to a view, at `start` on the scene's clock. */
  function present(view: SceneView, movement: Movement, start: number): void {
    const resting = restingOf(view)
    pieces.show(resting, movement, start)
    channels.show(resting, movement, start)
    for (const [part, card] of channels.parts) parts.set(part, card)
    stations.show(resting, movement, start)
    plates.show(resting, movement, start)
    pointWay.show(resting, movement, start)
  }

  /** Every movement under way is at its end at once, and so is the opening sequence. */
  function finishAll(): void {
    opening = null
    for (const mover of [flight, pieces, channels, stations, plates, pointWay]) mover.finish()
  }

  /** The page asked for a view: it hears once the picture rests there, and the next frame is drawn. */
  function headFor(view: SceneView): void {
    if (heading?.step !== view.step) toldWritten = null
    heading = view
    restPending = true
    touch.leavePart()
    dirty = true
    schedule()
  }

  /** Step 3.3: tells the page how much of the answer is written, so that it writes along. */
  function tellWritten(): void {
    if (heading?.step !== 'model-writing') return
    const written = stations.writtenAt(clock)
    if (written === toldWritten) return
    toldWritten = written
    on.written(written)
  }

  /** Draws the picture as it is at this moment. */
  function draw(): void {
    space.setPieces(pieces.draw(clock))
    channels.draw(clock, { reducedMotion })
    const queenOpenness = pieces.opennessOf('model', clock)
    stations.draw(clock, queenOpenness, { reducedMotion })
    plates.draw(clock, (whole) => pieces.opennessOf(whole, clock))
    point.draw({
      trail: pointWay.trailAt(clock, (seconds, whole) => pieces.opennessOf(whole, seconds)),
      presence: pointWay.presenceAt(clock),
      colour: pieces.stepColour,
      clock,
      reducedMotion,
    })
    const pose = flight.place(camera, { size, free: insetsAt(clock), clock, reducedMotion })
    space.follow(pose)
    labels.place(
      camera,
      { size, free: pose.free },
      {
        opacityOf: (whole) => pieces.opacityOf(whole, clock),
        labelOpacityOf: (whole) => pieces.labelOpacityOf(whole, clock),
        opennessOf: (whole) => pieces.opennessOf(whole, clock),
        heightOf: (station) => stationHeight('model', station, queenOpenness),
      },
    )
    space.setTime(reducedMotion ? 0 : clock)
    film.setGlow(opening === null ? 1 : openingGlow(clock - opening.start))
    film.render(reducedMotion ? 0 : clock)
  }

  let wasBusy = false
  function tick(now: number): void {
    frame = 0
    if (disposed) return
    const elapsed = Math.min((now - last) / 1000, LONGEST_FRAME_SECONDS)
    last = now
    if (!reducedMotion || busy(clock)) clock += elapsed

    flight.land(clock)
    const moving = busy(clock)
    // The last frame of a movement is drawn too, in its final state.
    if (wasBusy && !moving) {
      dirty = true
      touch.lookAgain()
    }
    wasBusy = moving
    if (moving || !reducedMotion || dirty) {
      draw()
      dirty = false
      tellWritten()
      tellOpening()
      if (restPending && !moving && heading !== null) {
        restPending = false
        touch.lookAgain()
        on.rest(heading)
      }
    }
    touch.update()
    watchSpeed(now)
    schedule()
  }

  /** Reports when full quality is too slow. Only a picture that is drawn all the time can be measured. */
  function watchSpeed(now: number): void {
    if (quality !== 'full' || reducedMotion || opening !== null) speed.startAnew()
    else if (speed.countFrame(now)) on.slow()
  }

  /**
   * Asks for the next frame, unless the tab is hidden or the graphics context is away: then the scene
   * stops drawing (design 14.3).
   */
  function schedule(): void {
    if (disposed || frame !== 0 || document.hidden || contextWatch.isLost) return
    frame = requestAnimationFrame(tick)
  }

  /** Goes on after a break, which counts neither for the clock nor for the speed. */
  function wake(): void {
    last = performance.now()
    speed.startAnew()
    dirty = true
    schedule()
  }

  function onVisibility(): void {
    if (document.hidden) {
      cancelAnimationFrame(frame)
      frame = 0
      return
    }
    wake()
  }

  /** Resizing keeps the step and frames it again, without an animation (design 14.3). */
  function onResize(): void {
    size = { width: window.innerWidth, height: window.innerHeight }
    fitWindow()
    // While the reader drags the window's edge every buffer is made anew: that says nothing about the speed.
    speed.startAnew()
    labels.remeasure()
    dirty = true
    schedule()
  }

  /** Draws every word in the scene again: another theme, or the fonts have arrived. */
  function redrawWords(): void {
    stations.redraw(look)
    plates.redraw(look, quality)
    prepare()
    dirty = true
  }

  // Fonts arrive late (design 22): the labels are measured and the words drawn again once they are
  // there.
  void document.fonts.ready.then(() => {
    if (disposed) return
    labels.remeasure()
    redrawWords()
    dirty = true
    schedule()
  })

  window.addEventListener('resize', onResize)
  document.addEventListener('visibilitychange', onVisibility)
  schedule()

  return {
    show(view, how) {
      const movement = movementOf(heading, view, how)
      const { framing, over } = restingOf(view)
      flight.flyTo(framing, movement, clock, over)
      present(view, movement, clock)
      headFor(view)
    },
    open(report, titleShownFor) {
      const start = openingStart(clock, titleShownFor)
      // It begins among all six pieces, asleep, and is then one long movement to the first step.
      flight.open(FRAMINGS.opening(), restingOf(FIRST_VIEW).framing, start)
      present({ ...FIRST_VIEW, mode: 'all' }, 'jump', start)
      present(FIRST_VIEW, 'opening', start)
      pieces.lightUp(start)
      channels.lightUp(start)
      opening = { start, phase: 'title', report }
      headFor(FIRST_VIEW)
      return () => {
        if (opening === null) return
        finishAll()
        dirty = true
        schedule()
      }
    },
    setTheme(theme) {
      // The page also sends the theme the scene was made with: its words are drawn already.
      if (look === LOOKS[theme]) return
      look = LOOKS[theme]
      applyLook()
      redrawWords()
      schedule()
    },
    setQuality(next) {
      // The page also sends the quality the scene was made with.
      if (quality === next) return
      quality = next
      speed.startAnew()
      applyQuality()
      applyLook()
      plates.redraw(look, quality)
      prepare()
      schedule()
    },
    setReducedMotion(reduced) {
      reducedMotion = reduced
      // Switched on during a movement, everything is in its final state at once (design 11.4).
      if (reduced) {
        finishAll()
        insets = { ...insets, duration: 0 }
      }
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
      const isLost = contextWatch.isLost
      contextWatch.dispose()
      touch.dispose()
      film.dispose()
      space.dispose()
      pieces.dispose()
      stations.dispose()
      plates.dispose()
      point.dispose()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) disposeDrawn(object)
      })
      renderer.dispose()
      // A context that is away already has nothing left to free.
      if (!isLost) renderer.forceContextLoss()
    },
  }
}
