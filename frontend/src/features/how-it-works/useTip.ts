// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useCallback, useRef, useState, type RefObject } from 'react'
import type { CardId } from './tour.ts'

/** Right of and below the pointer (design 4), in CSS pixels. */
const OFFSET = { x: 16, y: 14 }
/** The closest the tip comes to the window's edge, in CSS pixels. */
const MARGIN = 8

interface HoverTip {
  /** The part under the pointer, named by its card, or `null` for none. */
  hovered: CardId | null
  /** For the element that stands at the pointer. */
  place: RefObject<HTMLDivElement | null>
  /** The pointer is at this place in the window, over this part or over none. */
  onHover: (card: CardId | null, x: number, y: number) => void
}

/**
 * The tip under the pointer (design 4). It follows every move of the pointer, so its place is written
 * to the element and only another part renders the page again.
 */
export function useTip(): HoverTip {
  const [hovered, setHovered] = useState<CardId | null>(null)
  const place = useRef<HTMLDivElement>(null)
  const onHover = useCallback((card: CardId | null, x: number, y: number) => {
    setHovered(card)
    if (card === null || place.current === null) return
    // A percentage in `translate` is of the tip's own size.
    const across = `min(${String(x + OFFSET.x)}px, calc(100vw - 100% - ${String(MARGIN)}px))`
    const down = `min(${String(y + OFFSET.y)}px, calc(100vh - 100% - ${String(MARGIN)}px))`
    place.current.style.transform = `translate(${across}, ${down})`
  }, [])
  return { hovered, place, onHover }
}
