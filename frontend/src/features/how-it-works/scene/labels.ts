// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The labels beside the pieces (design 4.5, 17.2): the page writes them, the scene places and fades
// them.
import * as THREE from 'three'
import type { Size } from '../fit.ts'
import { WHOLE_IDS, type WholeId } from '../tour.ts'
import { PLACES } from './framings.ts'

/** Where a label stands (design 4.5): right of the piece's axis as the camera sees it, and up. */
const LABEL_RIGHT = 2.3
const LABEL_UP = 0.9
/** The closest a label comes to the window's edge, in CSS pixels. */
const LABEL_MARGIN = 18
/** The label's line points at the anchor, this far below the label's top (its `-mt-10`). */
const LINE_BELOW_TOP = 40
/** Below this opacity a label is not there at all; below the second it cannot be pressed. */
const LABEL_SHOWN = 0.01
const LABEL_PRESSABLE = 0.2

/** `value` kept between `low` and `high`, at least {@link LABEL_MARGIN} inside both. */
function within(value: number, low: number, high: number): number {
  return Math.max(low + LABEL_MARGIN, Math.min(value, high - LABEL_MARGIN))
}

export class Labels {
  /** Label sizes, measured once per element and window size: reading them costs a layout. */
  private boxes = new WeakMap<HTMLElement, Size>()
  private readonly right = new THREE.Vector3()
  private readonly anchor = new THREE.Vector3()
  private readonly layer: HTMLElement

  constructor(layer: HTMLElement) {
    this.layer = layer
  }

  /** Measures the labels again at their next placing: the window or the fonts changed. */
  remeasure(): void {
    this.boxes = new WeakMap()
  }

  /**
   * Places each label beside its piece: 2.3 units right of the piece's axis as the camera sees it,
   * 0.9 above its floor, never closer than 18px to the window's edge, and as visible as its piece,
   * which `opacityOf` says. A label of a piece that is not built stays hidden.
   */
  place(camera: THREE.Camera, size: Size, opacityOf: (whole: WholeId) => number | undefined): void {
    this.right.setFromMatrixColumn(camera.matrixWorld, 0)
    for (const element of this.layer.querySelectorAll('[data-whole]')) {
      if (!(element instanceof HTMLElement)) continue
      const whole = WHOLE_IDS.find((id) => id === element.dataset.whole)
      const pieceOpacity = whole === undefined ? undefined : opacityOf(whole)
      if (whole === undefined || pieceOpacity === undefined) {
        element.style.visibility = 'hidden'
        continue
      }
      const { x: pieceX, z: pieceZ } = PLACES[whole]
      const anchor = this.anchor
        .set(pieceX, LABEL_UP, pieceZ)
        .addScaledVector(this.right, LABEL_RIGHT)
        .project(camera)
      let box = this.boxes.get(element)
      if (box === undefined) {
        box = { width: element.offsetWidth, height: element.offsetHeight }
        this.boxes.set(element, box)
      }
      const x = within(((anchor.x + 1) / 2) * size.width, 0, size.width - box.width)
      const y = within(
        ((1 - anchor.y) / 2) * size.height,
        LINE_BELOW_TOP,
        size.height - box.height + LINE_BELOW_TOP,
      )
      const opacity = anchor.z > 1 ? 0 : pieceOpacity
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      element.style.opacity = opacity.toFixed(3)
      // A label that is not there is out of the tab order and the accessibility tree too.
      element.style.visibility = opacity > LABEL_SHOWN ? 'visible' : 'hidden'
      element.style.pointerEvents = opacity > LABEL_PRESSABLE ? 'auto' : 'none'
    }
  }
}
