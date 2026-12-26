// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// What a press, a move and the wheel on the canvas mean (design 5, #299): a click, a drag, or the
// browser's own zoom.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { WindowPlace } from './picking.ts'
import { Touch } from './touch.ts'

const canvas = document.createElement('canvas')
const on = { turn: vi.fn(), zoom: vi.fn(), pick: vi.fn(), hover: vi.fn() }

/** A picture whose left half is the Queen, and whose right half is empty. */
let touch: Touch
beforeEach(() => {
  // jsdom has no pointer capture.
  canvas.setPointerCapture = vi.fn()
  touch = new Touch({ canvas, partAt: ({ x }) => (x < 100 ? 'model' : null), on })
  return () => {
    touch.dispose()
    vi.clearAllMocks()
  }
})

function point(type: string, { x, y }: WindowPlace, init: PointerEventInit = {}): void {
  canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, ...init }))
}

describe('a press', () => {
  it('that moves less than 6px picks the part under it', () => {
    point('pointerdown', { x: 50, y: 50 })
    point('pointermove', { x: 53, y: 54 })
    point('pointerup', { x: 53, y: 54 })

    expect(on.pick.mock.calls).toEqual([['model']])
    expect(on.turn).not.toHaveBeenCalled()
  })

  it('on nothing picks nothing', () => {
    point('pointerdown', { x: 150, y: 50 })
    point('pointerup', { x: 150, y: 50 })

    expect(on.pick.mock.calls).toEqual([[null]])
  })

  it('that moves 6px turns the picture by all of its way, and picks nothing', () => {
    point('pointerdown', { x: 50, y: 50 })
    point('pointermove', { x: 56, y: 50 })
    point('pointermove', { x: 80, y: 40 })
    point('pointerup', { x: 80, y: 40 })

    expect(on.turn.mock.calls).toEqual([
      [6, 0],
      [24, -10],
    ])
    expect(on.pick).not.toHaveBeenCalled()
  })

  it('that the browser takes away is neither a click nor a drag any more', () => {
    point('pointerdown', { x: 50, y: 50 })
    point('pointercancel', { x: 50, y: 50 })
    point('pointermove', { x: 90, y: 50 })
    point('pointerup', { x: 90, y: 50 })

    expect(on.pick).not.toHaveBeenCalled()
    expect(on.turn).not.toHaveBeenCalled()
  })

  it('of another button does nothing', () => {
    point('pointerdown', { x: 50, y: 50 }, { button: 2 })
    point('pointerup', { x: 50, y: 50 }, { button: 2 })

    expect(on.pick).not.toHaveBeenCalled()
  })
})

describe('the pointer', () => {
  it('names the part it is over once a frame has been drawn, and no part once it leaves', () => {
    point('pointermove', { x: 50, y: 60 })
    expect(on.hover).not.toHaveBeenCalled()

    touch.update()
    point('pointerleave', { x: 50, y: 60 })
    touch.update()

    expect(on.hover.mock.calls).toEqual([
      ['model', 50, 60],
      [null, 0, 0],
    ])
  })

  it('names nothing while it drags', () => {
    point('pointermove', { x: 50, y: 50 })
    touch.update()
    point('pointerdown', { x: 50, y: 50 })
    point('pointermove', { x: 60, y: 50 })
    touch.update()

    expect(on.hover).toHaveBeenLastCalledWith(null, 0, 0)
  })
})

describe('the wheel', () => {
  function turnWheel(init: WheelEventInit): WheelEvent {
    const event = new WheelEvent('wheel', { cancelable: true, ...init })
    canvas.dispatchEvent(event)
    return event
  }

  it('moves the camera, and does not scroll the page', () => {
    const event = turnWheel({ deltaY: 120 })

    expect(on.zoom.mock.calls).toEqual([[120]])
    expect(event.defaultPrevented).toBe(true)
  })

  it('with Ctrl stays the browser’s own zoom', () => {
    const event = turnWheel({ deltaY: 120, ctrlKey: true })

    expect(on.zoom).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })
})
