// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The King asleep and awake (design 6.7, 9): he sleeps until the game of step 6.0 is over, then his seams
// light up from the foot upward. Plain numbers; `piece.ts` draws them.
import type { WholeId } from '../tour.ts'
import { AT_ONCE, fade, MovingNumber, type Span } from './motion.ts'
import { finishesFirst, TIMES, travels, type Movement } from './movement.ts'
import { SHAPES } from './profiles.ts'
import type { Resting } from './views.ts'

/** How long all his seams take to light up (design 6.7), and what share of it each one takes. */
const WAKING = { seconds: 1.2, seamShare: 0.5 }

/** The one piece that sleeps. */
const SLEEPER: WholeId = 'referee'

export class Waking {
  /** How far his waking is, from asleep (0) to awake (1). */
  private readonly awake = new MovingNumber(0)
  /** When the game is over, in seconds from the key press that leads to step 6.0. */
  private readonly gameOverAt: number

  constructor(gameOverAt: number) {
    this.gameOverAt = gameOverAt
  }

  /** When he is awake, on the scene's clock; `-Infinity` while nothing changes. */
  get ends(): number {
    return this.awake.ends
  }

  /**
   * On Next to him he wakes when the game is over, and at once when the reader enters him asleep among all
   * six pieces. In every other case he is awake from the start, and he falls asleep again once he is out of
   * sight.
   */
  show({ isRefereeAwake }: Resting, movement: Movement, clock: number): void {
    // "Look inside" while he still sleeps: the panel then shows the end of the game at once, and he follows.
    if (finishesFirst(movement) || isRefereeAwake) this.finish()
    const { pieceOut } = TIMES[movement]
    fade(this.awake, isRefereeAwake, {
      clock,
      comes: this.comingOn(movement),
      goes: { delay: pieceOut.delay + pieceOut.duration, duration: 0 },
    })
  }

  /** When he wakes on the way to a view in which he is awake. */
  private comingOn(movement: Movement): Span {
    if (travels(movement)) return { delay: this.gameOverAt, duration: WAKING.seconds }
    // He is in the picture already: his light must not jump.
    return movement === 'leave-all' ? { delay: 0, duration: WAKING.seconds } : AT_ONCE
  }

  /** He is awake, or asleep, at once. */
  finish(): void {
    this.awake.finish()
  }

  /**
   * How awake a seam is, from 0 to 1, counted from 0 at the foot, or `null` in a piece that never sleeps.
   */
  at(whole: WholeId, seam: number, clock: number): number | null {
    if (whole !== SLEEPER) return null
    const last = SHAPES[whole].cuts.length - 1
    const start = (seam / last) * (1 - WAKING.seamShare)
    const share = (this.awake.at(clock) - start) / WAKING.seamShare
    return Math.min(Math.max(share, 0), 1)
  }
}
