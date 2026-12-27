// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The times of the opening sequence (design 15), in seconds from its start. What fades, flies or comes at
// its end is a movement like the others, with its times in `movement.ts`; here is what only it has.
import type { OpeningPhase } from '../sceneContract.ts'
import { WHOLE_IDS, type WholeId } from '../tour.ts'
import { progress, type Span } from './motion.ts'

/** The title goes and the picture comes; the panel, the transport and the settings come; it is over. */
const PICTURE_FROM = 2.3
const ARRIVAL_FROM = 7.2
export const OPENING_SECONDS = 8.6

/** The seams light up piece by piece, from the Pawn on. */
const LIGHTING = { from: 3.2, apart: 0.22, duration: 0.6 }

/**
 * When the lights begin to glow. Far away a seam is about one pixel high: as the camera flies, its glow would
 * come and go from frame to frame, and nothing may flash (design 18).
 */
const GLOWING = { start: 6.6, duration: 1.4 }

/** How far the opening sequence is after so many seconds, or `null` once it is over. */
export function openingPhase(seconds: number): OpeningPhase | null {
  if (seconds >= OPENING_SECONDS) return null
  if (seconds >= ARRIVAL_FROM) return 'arrival'
  return seconds >= PICTURE_FROM ? 'picture' : 'title'
}

/** How strongly the lights glow after so many seconds, from 0 to 1. */
export function openingGlow(seconds: number): number {
  return progress(GLOWING, seconds)
}

/** When the seams of a piece light up. */
export function lightingOf(whole: WholeId): Span {
  const { from, apart, duration } = LIGHTING
  return { delay: from + WHOLE_IDS.indexOf(whole) * apart, duration }
}
