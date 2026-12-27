// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useEffect, useRef, type RefObject } from 'react'
import type { CardId } from './tour.ts'

interface CardFocus {
  /** For "About this part", which gets the focus when nothing else can take it back. */
  about: RefObject<HTMLButtonElement | null>
  /** Says what opens the card now. */
  rememberOpener: (element: HTMLElement | null) => void
}

/**
 * Focus goes back to what opened the card when it closes, or to "About this part" (design 7.1). In the view
 * of all six there is no panel, and `next` takes it.
 */
export function useCardFocus(
  card: CardId | null,
  next: RefObject<HTMLButtonElement | null>,
): CardFocus {
  const about = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const hadCard = useRef(false)
  useEffect(() => {
    if (card !== null) {
      hadCard.current = true
      return
    }
    if (!hadCard.current) return
    hadCard.current = false
    const back = opener.current
    opener.current = null
    // A step change closes the card with Next or an arrow key, which keeps its own focus.
    if (back !== null && back.isConnected && document.activeElement === document.body) back.focus()
    else if (document.activeElement === document.body) (about.current ?? next.current)?.focus()
  }, [card, next])

  function rememberOpener(element: HTMLElement | null): void {
    opener.current = element
  }

  return { about, rememberOpener }
}
