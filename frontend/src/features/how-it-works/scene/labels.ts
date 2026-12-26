// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The labels in space (design 4.5, 17.2): the page writes them, the scene places and fades them. One
// stands beside a closed piece, and three small pills beside the stations of the opened Queen.
import * as THREE from 'three'
import type { Size } from '../fit.ts'
import { QUEEN_STATION_IDS, type QueenStationId } from '../sceneContract.ts'
import { WHOLE_IDS, type WholeId } from '../tour.ts'
import { PLACES } from './framings.ts'

/** Where a piece's label stands: right of its axis as the camera sees it, and above its floor. */
const WHOLE_LABEL = { right: 2.3, up: 0.9 }
/** Where a station's pill stands: right of the axis, and above the middle of its gap. */
const STATION_PILL = { right: 3, up: 0.75 }
/** The label is gone well before the piece is open: at 1 / 1.6 of the opening. */
const LABEL_FADE = 1.6
/** The pills come in the last part of the opening. */
const PILLS_FROM = 0.4
/** The closest a label comes to the window's edge, in CSS pixels. */
const LABEL_MARGIN = 18
/** The anchor of each kind lies this far below its top: `-mt-10` and `-mt-4` on the elements. */
const ANCHOR_BELOW_TOP = { whole: 40, station: 16 }
/** Below this opacity a label is not there at all; below the second it cannot be pressed. */
const LABEL_SHOWN = 0.01
const LABEL_PRESSABLE = 0.2

/** What the labels need to know of the pieces at this moment. */
interface PiecesNow {
  /** How visible a piece is, or `undefined` if it is not built. */
  opacityOf: (whole: WholeId) => number | undefined
  /** How far open it is, from 0 to 1. */
  opennessOf: (whole: WholeId) => number
  /** The height of the middle of a station's gap. */
  heightOf: (station: QueenStationId) => number
}

/** Where a label points, and how visible it is. */
interface Anchor {
  whole: WholeId
  y: number
  right: number
  belowTop: number
  opacity: number
}

/** `value` kept between `low` and `high`, at least {@link LABEL_MARGIN} inside both. */
function within(value: number, low: number, high: number): number {
  return Math.max(low + LABEL_MARGIN, Math.min(value, high - LABEL_MARGIN))
}

/** The anchor of a label element, or `undefined` for one whose piece is not built. */
function anchorOf({ dataset }: HTMLElement, pieces: PiecesNow): Anchor | undefined {
  const station = QUEEN_STATION_IDS.find((id) => id === dataset.station)
  const whole =
    station === undefined ? WHOLE_IDS.find((id) => id === dataset.whole) : ('model' as const)
  const visible = whole === undefined ? undefined : pieces.opacityOf(whole)
  if (whole === undefined || visible === undefined) return undefined
  const openness = pieces.opennessOf(whole)
  if (station === undefined) {
    const { right, up } = WHOLE_LABEL
    const opacity = visible * Math.max(0, 1 - openness * LABEL_FADE)
    return { whole, y: up, right, belowTop: ANCHOR_BELOW_TOP.whole, opacity }
  }
  const { right, up } = STATION_PILL
  const opacity = (visible * Math.max(0, openness - PILLS_FROM)) / (1 - PILLS_FROM)
  const y = pieces.heightOf(station) + up
  return { whole, y, right, belowTop: ANCHOR_BELOW_TOP.station, opacity }
}

export class Labels {
  /** Label sizes, measured once per element and window size: reading them costs a layout. */
  private boxes = new WeakMap<HTMLElement, Size>()
  private readonly right = new THREE.Vector3()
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
   * window's edge. The label of a piece fades as the piece opens, the pills as it closes; a label of
   * a piece that is not built stays hidden.
   */
  place(camera: THREE.Camera, size: Size, pieces: PiecesNow): void {
    this.right.setFromMatrixColumn(camera.matrixWorld, 0)
    for (const element of this.layer.querySelectorAll('[data-whole], [data-station]')) {
      if (!(element instanceof HTMLElement)) continue
      const anchor = anchorOf(element, pieces)
      if (anchor === undefined) {
        element.style.visibility = 'hidden'
        continue
      }
      const { x: pieceX, z: pieceZ } = PLACES[anchor.whole]
      const point = this.point
        .set(pieceX, anchor.y, pieceZ)
        .addScaledVector(this.right, anchor.right)
        .project(camera)
      let box = this.boxes.get(element)
      if (box === undefined) {
        box = { width: element.offsetWidth, height: element.offsetHeight }
        this.boxes.set(element, box)
      }
      const x = within(((point.x + 1) / 2) * size.width, 0, size.width - box.width)
      const y = within(
        ((1 - point.y) / 2) * size.height,
        anchor.belowTop,
        size.height - box.height + anchor.belowTop,
      )
      const opacity = point.z > 1 ? 0 : anchor.opacity
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      element.style.opacity = opacity.toFixed(3)
      // A label that is not there is out of the tab order and the accessibility tree too.
      element.style.visibility = opacity > LABEL_SHOWN ? 'visible' : 'hidden'
      element.style.pointerEvents = opacity > LABEL_PRESSABLE ? 'auto' : 'none'
    }
  }
}
