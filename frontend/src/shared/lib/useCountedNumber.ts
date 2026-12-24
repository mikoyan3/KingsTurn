import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from './useReducedMotion.ts'

/** How long a changed number takes to count to its new value. */
const COUNT_MS = 700

/**
 * A number as it is shown (product design §11, "numbers count"): the first time at once, and after a
 * change counting from the old value to the new one, so the reader notices what changed. It passes
 * whole numbers on the way and ends on the exact value. With reduced motion it jumps. Given `from`,
 * it counts up from there when first shown too, as Final mix's verdict Accuracies do (#254), over
 * `durationMs` (Final mix's 1000ms for those, #263).
 */
export function useCountedNumber(value: number, from = value, durationMs = COUNT_MS): number {
  const reducedMotion = useReducedMotion()
  const [shown, setShown] = useState(from)
  // What is on screen now, also in the middle of a count: a new change counts on from there.
  const current = useRef(from)

  useEffect(() => {
    const countFrom = current.current
    let frame: number
    if (reducedMotion || countFrom === value) {
      current.current = value
      // Shown at once (reduced motion skips the state), kept for when motion comes back.
      frame = requestAnimationFrame(() => {
        setShown(value)
      })
      return () => {
        cancelAnimationFrame(frame)
      }
    }
    // Timed from the first frame's own clock, which need not be `performance.now()`'s.
    let start: number | undefined
    frame = requestAnimationFrame(function tick(now: number) {
      start ??= now
      const progress = Math.min(1, Math.max(0, (now - start) / durationMs))
      // Fast at first, settling at the end.
      const eased = 1 - (1 - progress) ** 3
      const next = progress === 1 ? value : Math.round(countFrom + (value - countFrom) * eased)
      current.current = next
      setShown(next)
      if (progress < 1) frame = requestAnimationFrame(tick)
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [value, reducedMotion, durationMs])

  return reducedMotion ? value : shown
}
