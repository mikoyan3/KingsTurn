// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The times of the opening sequence (design 15), in seconds from its start. What fades, flies or comes at
// its end is a movement like the others, with its times in `movement.ts`; here is what only it has.
import type { OpeningPhase } from '../sceneContract.ts'
import { WHOLE_IDS, type WholeId } from '../tour.ts'
import { progress, type Span } from './motion.ts'

/** The title goes and the picture comes; the panel, the transport and the settings come; it is over. */
const PICTURE_FROM = 2.3
const ARRIVAL_FROM = 7.2
/** The title stays at least so long once the scene is made: its first pictures are slow to draw. */
const TITLE_LEFT = 0.5
export const OPENING_SECONDS = 8.6

/** The seams light up piece by piece, from the Pawn on. */
const LIGHTING = { from: 3.2, apart: 0.22, duration: 0.6 }

/**
 * When the lights begin to glow. Far away a seam is about one pixel high: as the camera flies, its glow would
 * come and go from frame to frame, and nothing may flash (design 18).
 */
const GLOWING = { start: 6.6, duration: 1.4 }

/**
 * When the opening sequence began, on the scene's clock, if the title has been on screen for so many seconds
 * at `clock`: that time counts, but for what the title still needs.
 */
export function openingStart(clock: number, titleShownFor: number): number {
  return clock - Math.min(titleShownFor, PICTURE_FROM - TITLE_LEFT)
}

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

/** When a piece lights up, or `null` for the King, who sleeps until the game is over. */
export function lightingOf(whole: WholeId): Span | null {
  if (whole === 'referee') return null
  const { from, apart, duration } = LIGHTING
  return { delay: from + WHOLE_IDS.indexOf(whole) * apart, duration }
}
