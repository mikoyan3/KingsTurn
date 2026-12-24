import { useMediaQuery } from './useMediaQuery.ts'

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

/**
 * Whether the reader's system asks for reduced motion, kept current when the setting changes. The
 * Game board reads it to place Moves without sliding, drawing or pulsing; a CSS `motion-reduce:`
 * variant cannot switch off react-chessboard's own slide.
 */
export function useReducedMotion(): boolean {
  return useMediaQuery(REDUCED_MOTION_QUERY)
}
