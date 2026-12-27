// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The seams of a closed piece that light up as the point passes them in the round trip and on its way
// out of it to the Rook (design 6.5, 6.6, 11.3): the first in the colour the point comes in, the others in
// the colour it leaves with. Plain numbers; `piece.ts` draws them.
import type { WholeId } from '../tour.ts'
import { channelBetween, CHANNELS } from './channelWays.ts'
import { finishesFirst, TIMES, type Movement } from './movement.ts'
import { gapPassings } from './pointWay.ts'
import type { Resting } from './views.ts'

/** How long a seam flares (design 11.3), and how much of that it takes to be at its brightest. */
const FLARE = { seconds: 0.5, rise: 0.2 }

/** A seam brighter than at rest: in which colour, and how much, from 0 to 1. */
export interface Flare {
  colour: 'blue' | 'orange'
  strength: number
}

/** The flares of one passage: when each seam's begins, on the scene's clock, from the bottom up. */
interface Passage {
  whole: WholeId
  starts: readonly number[]
  arriving: Flare['colour']
  leaving: Flare['colour']
}

export class SeamFlares {
  private passage: Passage | null = null

  /** When the last flare is over, on the scene's clock; `-Infinity` without one. */
  get ends(): number {
    const last = this.passage?.starts.at(-1)
    return last === undefined ? -Infinity : last + FLARE.seconds
  }

  /**
   * On Next from the pair of the round trip, the seams of the piece the point passes through flare. Any other
   * movement cancels its way: a flare that has begun fades out, and no other begins.
   */
  show({ through }: Resting, movement: Movement, clock: number): void {
    if (finishesFirst(movement)) this.finish()
    const passes = movement === 'round-trip' || movement === 'from-pair'
    if (!passes || through === null) {
      this.cancel(clock)
      return
    }
    const { from, to, colour } = CHANNELS[through]
    // It came to this piece by the other channel of the two. No channel leads back from the Rook: the text
    // comes in as it goes out.
    const back = channelBetween(to, from)
    this.passage = {
      whole: from,
      starts: gapPassings(from, TIMES[movement].point).map((seconds) => clock + seconds),
      arriving: back === null ? colour : CHANNELS[back].colour,
      leaving: colour,
    }
  }

  /** Leaves only the flares that have begun by `clock`. */
  private cancel(clock: number): void {
    if (this.passage === null) return
    // They begin from the bottom up, so those left keep their seams.
    const starts = this.passage.starts.filter((start) => start < clock)
    this.passage = { ...this.passage, starts }
  }

  /** Every flare is over at once. */
  finish(): void {
    this.passage = null
  }

  /** The flare of a seam, counted from 0 at the bottom, or `null` while it is as at rest. */
  at(whole: WholeId, seam: number, clock: number): Flare | null {
    const start = this.passage?.starts[seam]
    if (this.passage?.whole !== whole || start === undefined) return null
    const share = (clock - start) / FLARE.seconds
    if (share <= 0 || share >= 1) return null
    const strength = share < FLARE.rise ? share / FLARE.rise : ((1 - share) / (1 - FLARE.rise)) ** 2
    return { colour: seam === 0 ? this.passage.arriving : this.passage.leaving, strength }
  }
}
