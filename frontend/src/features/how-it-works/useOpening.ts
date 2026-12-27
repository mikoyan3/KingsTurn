// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useEffect, useRef, useState } from 'react'
import type { OpeningPhase } from './sceneContract.ts'

/** Whether the opening sequence has played since the page load: it plays only once (design 3.1). */
let hasPlayed = false

/** F5, F11 and the like, and anything with Ctrl, Alt or the system's key, stay the browser's own. */
function isForBrowser(event: KeyboardEvent): boolean {
  return event.ctrlKey || event.altKey || event.metaKey || /^F\d+$/.test(event.key)
}

interface Opening {
  /** How far the opening sequence is, or `null` while it does not play. */
  phase: OpeningPhase | null
  /** Goes on to a phase, or ends the sequence with `null`. */
  setPhase: (phase: OpeningPhase | null) => void
}

/**
 * The opening sequence as the page sees it (design 3.1, 15). It begins with the title when the page is
 * entered at its own address (`isEntrance`) for the first time since the page load; the scene says when
 * each later phase comes. Any key, click or tap ends it, and that key does nothing else on the page.
 */
export function useOpening(isEntrance: boolean): Opening {
  const [phase, setPhase] = useState<OpeningPhase | null>(() =>
    isEntrance && !hasPlayed ? 'title' : null,
  )
  const isPlaying = phase !== null
  /** The key that skipped it: held down, it repeats, and the repeats do nothing either. */
  const skippedWith = useRef<string | null>(null)

  useEffect(() => {
    if (isPlaying) hasPlayed = true
  }, [isPlaying])

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (!event.repeat) skippedWith.current = null
      const isHeldSkip = event.repeat && event.key === skippedWith.current
      if (!isPlaying && !isHeldSkip) return
      event.stopPropagation()
      if (!isForBrowser(event)) event.preventDefault()
      // Enter on the link that led here may still be held down: that is no wish to skip.
      if (!isPlaying || event.repeat) return
      skippedWith.current = event.key
      setPhase(null)
    }
    // Before anything on the page hears the key.
    window.addEventListener('keydown', onKey, { capture: true })
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true })
    }
  }, [isPlaying])

  useEffect(() => {
    if (!isPlaying) return
    // A tap is a click too. Not on the press: the buttons that come would get the rest of the tap.
    function onClick(): void {
      setPhase(null)
    }
    window.addEventListener('click', onClick, { capture: true })
    return () => {
      window.removeEventListener('click', onClick, { capture: true })
    }
  }, [isPlaying])

  return { phase, setPhase }
}
