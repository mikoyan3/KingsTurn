// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// Whether full quality is too slow on this machine (design 14.1), from the times of its frames. Plain
// numbers, so that it is tested without a picture.

/** The speed is judged over windows of this length. */
const WINDOW_MS = 3000
const LEAST_FRAMES_PER_SECOND = 40
/** One slow window can be a hitch, such as the first pictures of a scene; so many in a row are not. */
const SLOW_WINDOWS = 2

export class SpeedWatch {
  /** When the current window began, or `null` before its first frame. */
  private since: number | null = null
  private frames = 0
  private slowWindows = 0

  /** Counts a frame drawn at `now`, in ms: `true` when full quality is too slow, by the last windows. */
  countFrame(now: number): boolean {
    if (this.since === null) {
      this.since = now
      return false
    }
    this.frames += 1
    const elapsed = now - this.since
    if (elapsed < WINDOW_MS) return false
    const isSlow = (this.frames * 1000) / elapsed < LEAST_FRAMES_PER_SECOND
    this.slowWindows = isSlow ? this.slowWindows + 1 : 0
    this.since = now
    this.frames = 0
    if (this.slowWindows < SLOW_WINDOWS) return false
    this.slowWindows = 0
    return true
  }

  /** Forgets what it has seen: the next frame is the first of a new measurement. */
  startAnew(): void {
    this.since = null
    this.frames = 0
    this.slowWindows = 0
  }
}
