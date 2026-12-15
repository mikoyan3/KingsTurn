import { createContext, use, useEffect } from 'react'

/**
 * Which of the page's glows leans in (#263): `start` the blue one at the top left, `end` the orange
 * one at the bottom right, `null` both at rest.
 */
export type GlowLean = 'start' | 'end' | null

/** Set by `GlowsProvider`; without one, leaning does nothing. */
export const SetGlowLean = createContext<(lean: GlowLean) => void>(() => {})

/** Leans the glows toward `lean` while the calling screen shows it, and lets them rest after. */
export function useGlowLean(lean: GlowLean): void {
  const setLean = use(SetGlowLean)
  useEffect(() => {
    setLean(lean)
    return () => {
      setLean(null)
    }
  }, [setLean, lean])
}
