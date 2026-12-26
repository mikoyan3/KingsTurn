// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// How visible one station is, and how much of its work is done, both from 0 to 1 (design 11.3): the
// same for the Queen's three and for every plate.
import { MovingNumber, type Span } from './motion.ts'
import { finishesFirst, TIMES, travels, type Movement } from './movement.ts'

export class StationProgress {
  private readonly presence = new MovingNumber(0)
  private readonly work = new MovingNumber(1)
  /** When its work last began anew, on the scene's clock: before it the station is still empty. */
  private emptyUntil = -Infinity

  /** When the last movement is over, on the scene's clock; `-Infinity` while none runs. */
  get ends(): number {
    return Math.max(this.presence.ends, this.work.ends)
  }

  presenceAt(clock: number): number {
    return this.presence.at(clock)
  }

  workAt(clock: number): number {
    return this.work.at(clock)
  }

  /** Whether the station's work has not begun: what is still seen of it is from before. */
  isEmptyAt(clock: number): boolean {
    return clock < this.emptyUntil
  }

  /**
   * Shows the station in a view, or hides it. On Next it plays its work from the start, in the time of
   * `work`; in every other case it comes with its work done.
   */
  show(isShown: boolean, movement: Movement, clock: number, work: Span): void {
    if (finishesFirst(movement)) this.finish()
    if (!isShown) this.hide(movement, clock)
    // Step 3.4 stays at the station of 3.3, whose work is done.
    else if (travels(movement) && movement !== 'request') this.play(movement, clock, work)
    else this.showDone(movement, clock)
  }

  /** Every movement under way is at its end at once. */
  finish(): void {
    this.presence.finish()
    this.work.finish()
    this.emptyUntil = -Infinity
  }

  private hide(movement: Movement, clock: number): void {
    if (this.presence.heading !== 0)
      this.presence.move(clock, { to: 0, ...TIMES[movement].stationOut })
  }

  /** The station's work from its start. One that "Look inside" left there fades out first. */
  private play(movement: Movement, clock: number, work: Span): void {
    const { stationIn, stationOut } = TIMES[movement]
    this.presence.move(clock, { to: 0, ...stationOut }, { to: 1, ...stationIn })
    const emptied = stationOut.delay + stationOut.duration
    this.work.move(clock, { to: 0, delay: emptied, duration: 0 }, { to: 1, ...work })
    this.emptyUntil = clock + emptied
  }

  /** The station with its work done; work still under way hurries to its end. */
  private showDone(movement: Movement, clock: number): void {
    const { stationIn, stationOut } = TIMES[movement]
    if (this.work.heading !== 1 || this.work.ends > clock)
      this.work.move(clock, { to: 1, ...stationOut })
    if (this.presence.heading !== 1) this.presence.move(clock, { to: 1, ...stationIn })
  }
}
