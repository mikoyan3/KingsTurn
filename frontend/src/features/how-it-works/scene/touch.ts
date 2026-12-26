// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// What the reader does on the picture itself (design 5): a drag turns it, the wheel comes closer or
// goes farther, a click picks the part under it, and the part under a resting pointer is named. One
// pointer at a time; a press that moves is a drag and never a click.
import type { CardId } from '../tour.ts'
import type { WindowPlace } from './picking.ts'

/** How far a press may move and still be a click, in CSS pixels. */
const CLICK_SLOP = 6

interface TouchOptions {
  canvas: HTMLCanvasElement
  /** The part at a place in the window, as it was last drawn. */
  partAt: (place: WindowPlace) => CardId | null
  on: {
    /** Dragged by so many CSS pixels. */
    turn: (across: number, down: number) => void
    /** The wheel turned by so many CSS pixels; down is positive. */
    zoom: (down: number) => void
    pick: (card: CardId | null) => void
    hover: (card: CardId | null, x: number, y: number) => void
  }
}

/** A press under way: where it started, where it is now, and whether it has become a drag. */
interface Press {
  id: number
  start: WindowPlace
  last: WindowPlace
  isDrag: boolean
}

export class Touch {
  private readonly options: TouchOptions
  private press: Press | null = null
  /** Where the pointer rests over the picture, or `null` while it is elsewhere or drags. */
  private pointer: WindowPlace | null = null
  private hovered: CardId | null = null
  /** Whether the pointer or the picture has moved since the part under the pointer was looked up. */
  private stale = false
  private readonly listening = new AbortController()

  constructor(options: TouchOptions) {
    this.options = options
    const { canvas } = options
    const { signal } = this.listening
    canvas.style.cursor = 'grab'
    // A finger turns the picture too.
    canvas.style.touchAction = 'none'
    // A press on the picture takes the focus from nothing, and a drag selects no text of the page.
    canvas.addEventListener(
      'mousedown',
      (event) => {
        event.preventDefault()
      },
      { signal },
    )
    canvas.addEventListener('pointerdown', this.onDown, { signal })
    canvas.addEventListener('pointermove', this.onMove, { signal })
    canvas.addEventListener('pointerup', this.onUp, { signal })
    canvas.addEventListener('pointercancel', this.onCancel, { signal })
    canvas.addEventListener('pointerleave', this.onLeave, { signal })
    canvas.addEventListener('wheel', this.onWheel, { signal, passive: false })
  }

  /** The picture moves away from under the pointer: nothing is named until it rests or moves. */
  leavePart(): void {
    this.name(null, { x: 0, y: 0 })
  }

  /** The picture has moved: what lies under a pointer at rest may have changed. */
  lookAgain(): void {
    this.stale = true
  }

  /** Names the part under the pointer. Once per frame at most, after drawing: it costs a search. */
  update(): void {
    if (!this.stale) return
    this.stale = false
    if (this.pointer === null) {
      this.leavePart()
      return
    }
    const card = this.options.partAt(this.pointer)
    this.options.canvas.style.cursor = card === null ? 'grab' : 'pointer'
    this.name(card, this.pointer)
  }

  dispose(): void {
    this.listening.abort()
  }

  private name(card: CardId | null, { x, y }: WindowPlace): void {
    if (card === null && this.hovered === null) return
    this.hovered = card
    this.options.on.hover(card, x, y)
  }

  private pointTo(place: WindowPlace | null): void {
    this.pointer = place
    this.stale = true
  }

  private readonly onDown = (event: PointerEvent): void => {
    if (event.button !== 0 || this.press !== null) return
    const place = placeOf(event)
    this.press = { id: event.pointerId, start: place, last: place, isDrag: false }
    this.options.canvas.setPointerCapture(event.pointerId)
  }

  private readonly onMove = (event: PointerEvent): void => {
    const place = placeOf(event)
    const { press } = this
    if (press === null) {
      this.pointTo(place)
      return
    }
    if (press.id !== event.pointerId) return
    if (!press.isDrag) {
      if (Math.hypot(place.x - press.start.x, place.y - press.start.y) < CLICK_SLOP) return
      press.isDrag = true
      this.pointTo(null)
      this.options.canvas.style.cursor = 'grabbing'
    }
    this.options.on.turn(place.x - press.last.x, place.y - press.last.y)
    press.last = place
  }

  private readonly onUp = (event: PointerEvent): void => {
    const { press } = this
    if (press?.id !== event.pointerId) return
    this.press = null
    const place = placeOf(event)
    if (!press.isDrag) this.options.on.pick(this.options.partAt(place))
    this.pointTo(place)
  }

  private readonly onCancel = (event: PointerEvent): void => {
    if (this.press?.id !== event.pointerId) return
    this.press = null
    this.pointTo(null)
  }

  private readonly onLeave = (): void => {
    this.pointTo(null)
  }

  private readonly onWheel = (event: WheelEvent): void => {
    // With Ctrl, and for a pinch on a touchpad, the wheel is the browser's own zoom (design 18).
    if (event.ctrlKey) return
    event.preventDefault()
    this.options.on.zoom(event.deltaY)
  }
}

function placeOf(event: PointerEvent): WindowPlace {
  return { x: event.clientX, y: event.clientY }
}
