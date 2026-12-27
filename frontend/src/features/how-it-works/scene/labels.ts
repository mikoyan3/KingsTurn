// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The labels in space (design 4.5, 17.2): the page writes them, the scene places and fades them. One
// stands beside a closed piece, or one under each foot where two stand, and three small pills beside the
// stations of the opened Queen.
import * as THREE from 'three'
import type { Size } from '../fit.ts'
import { QUEEN_STATION_IDS, type Insets, type QueenStationId } from '../sceneContract.ts'
import { ROUND_TRIP_PIECES, WHOLE_IDS, type WholeId } from '../tour.ts'
import { PLACES } from './framings.ts'
import { builtShape } from './profiles.ts'

/** Where a piece's label stands: right of its axis as the camera sees it, and above its floor. */
const WHOLE_LABEL = { right: 2.3, up: 0.9 }
/** Where a station's pill stands: right of the axis, and above the middle of its gap. */
const STATION_PILL = { right: 3, up: 0.75 }
/**
 * How far a label under a foot may reach below the free area, in CSS pixels: the transport begins 15px
 * below it. In a low window the label comes closer to its foot instead (design 4.5).
 */
const BELOW_FREE_AREA = 12
/** Both labels of the pair stand below the wider foot, so that they are level. */
const WIDEST_FOOT = Math.max(...ROUND_TRIP_PIECES.map((whole) => builtShape(whole).foot))
/** The pills come in the last part of the opening. */
const PILLS_FROM = 0.4
/** The closest a label comes to the window's edge, in CSS pixels. */
const LABEL_MARGIN = 18
/**
 * The anchor of each kind lies this far below its top, in CSS pixels: `-mt-10` and `-mt-4` on the
 * elements. A label under a foot begins below its anchor: `mt-3.5`.
 */
const ANCHOR_BELOW_TOP = { whole: 40, station: 16, underFoot: -14 }
/** Below this opacity a label is not there at all; below the second it cannot be pressed. */
const LABEL_SHOWN = 0.01
const LABEL_PRESSABLE = 0.2

/** What the labels need to know of the pieces at this moment. */
interface PiecesNow {
  /** How visible a piece is, or `undefined` if it is not built. */
  opacityOf: (whole: WholeId) => number | undefined
  /** How visible its label is, or `undefined` if it is not built. */
  labelOpacityOf: (whole: WholeId) => number | undefined
  /** How far open it is, from 0 to 1. */
  opennessOf: (whole: WholeId) => number
  /** The height of the middle of a station's gap. */
  heightOf: (station: QueenStationId) => number
}

/** The window, and the free area of it (design 10.1), in CSS pixels. */
interface Room {
  size: Size
  free: Insets
}

/** Where a label points, and how visible it is. */
interface Anchor {
  whole: WholeId
  y: number
  right: number
  /** How far the anchor lies below the label's top, in CSS pixels; above it when negative. */
  belowTop: number
  /** The radius of the foot it stands centred below, or `null` for one beside its piece. */
  underFoot: number | null
  opacity: number
}

/** `value` kept between `low` and `high`, at least {@link LABEL_MARGIN} inside both. */
function within(value: number, low: number, high: number): number {
  return Math.max(low + LABEL_MARGIN, Math.min(value, high - LABEL_MARGIN))
}

/** The anchor of a label element, or `undefined` for one whose piece is not built. */
function anchorOf({ dataset }: HTMLElement, pieces: PiecesNow): Anchor | undefined {
  const station = QUEEN_STATION_IDS.find((id) => id === dataset.station)
  if (station === undefined) {
    const whole = WHOLE_IDS.find((id) => id === dataset.whole)
    const opacity = whole === undefined ? undefined : pieces.labelOpacityOf(whole)
    if (whole === undefined || opacity === undefined) return undefined
    if (dataset.underFoot !== undefined) {
      const belowTop = ANCHOR_BELOW_TOP.underFoot
      return { whole, y: 0, right: 0, belowTop, underFoot: WIDEST_FOOT, opacity }
    }
    const { right, up } = WHOLE_LABEL
    const belowTop = ANCHOR_BELOW_TOP.whole
    return { whole, y: up, right, belowTop, underFoot: null, opacity }
  }
  const whole = 'model'
  const visible = pieces.opacityOf(whole)
  if (visible === undefined) return undefined
  const { right, up } = STATION_PILL
  const opacity = (visible * Math.max(0, pieces.opennessOf(whole) - PILLS_FROM)) / (1 - PILLS_FROM)
  const y = pieces.heightOf(station) + up
  const belowTop = ANCHOR_BELOW_TOP.station
  return { whole, y, right, belowTop, underFoot: null, opacity }
}

export class Labels {
  /** Label sizes, measured once per element and window size: reading them costs a layout. */
  private boxes = new WeakMap<HTMLElement, Size>()
  private readonly right = new THREE.Vector3()
  private readonly front = new THREE.Vector3()
  private readonly point = new THREE.Vector3()
  private readonly layer: HTMLElement

  constructor(layer: HTMLElement) {
    this.layer = layer
  }

  /** Measures the labels again at their next placing: the window or the fonts changed. */
  remeasure(): void {
    this.boxes = new WeakMap()
  }

  /**
   * Places each label right of its piece's axis as the camera sees it, never closer than 18px to the
   * window's edge, or centred under its foot. The label of a piece fades as the piece opens, the pills as
   * it closes; a label of a piece that is not built stays hidden.
   */
  place(camera: THREE.Camera, room: Room, pieces: PiecesNow): void {
    this.right.setFromMatrixColumn(camera.matrixWorld, 0)
    this.front.setFromMatrixColumn(camera.matrixWorld, 2).setY(0).normalize()
    for (const element of this.layer.querySelectorAll('[data-whole], [data-station]')) {
      if (!(element instanceof HTMLElement)) continue
      const anchor = anchorOf(element, pieces)
      if (anchor === undefined) {
        element.style.visibility = 'hidden'
        continue
      }
      const { x, y, isAhead } = this.placeOf(anchor, this.boxOf(element), { camera, room })
      const opacity = isAhead ? anchor.opacity : 0
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      element.style.opacity = opacity.toFixed(3)
      // A label that is not there is out of the tab order and the accessibility tree too.
      element.style.visibility = opacity > LABEL_SHOWN ? 'visible' : 'hidden'
      element.style.pointerEvents = opacity > LABEL_PRESSABLE ? 'auto' : 'none'
    }
  }

  /** Where the anchor of a label lies in the window, and whether it is in front of the camera. */
  private placeOf(
    anchor: Anchor,
    box: Size,
    { camera, room: { size, free } }: { camera: THREE.Camera; room: Room },
  ): { x: number; y: number; isAhead: boolean } {
    const { whole, right, belowTop, underFoot } = anchor
    const inWindow = (front: number) => {
      const { x, y, z } = this.point
        .set(PLACES[whole].x, anchor.y, PLACES[whole].z)
        .addScaledVector(this.right, right)
        .addScaledVector(this.front, front)
        .project(camera)
      return { x: ((x + 1) / 2) * size.width, y: ((1 - y) / 2) * size.height, isAhead: z <= 1 }
    }
    const { x, y, isAhead } = inWindow(0)
    const limit = { x: size.width - box.width, y: size.height - box.height + belowTop }
    if (underFoot === null)
      return { x: within(x, 0, limit.x), y: within(y, belowTop, limit.y), isAhead }
    // The edge of the foot nearest to the camera is its lowest in the window.
    const lowest = limit.y - free.bottom + BELOW_FREE_AREA
    return {
      x: within(x - box.width / 2, 0, limit.x),
      y: Math.min(inWindow(underFoot).y, lowest),
      isAhead,
    }
  }

  private boxOf(element: HTMLElement): Size {
    const known = this.boxes.get(element)
    if (known !== undefined) return known
    const box = { width: element.offsetWidth, height: element.offsetHeight }
    this.boxes.set(element, box)
    return box
  }
}
