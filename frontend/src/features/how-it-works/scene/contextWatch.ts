// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The graphics context can go away: the driver restarts, or the browser takes it back (design 3.5, 14.3).
// This module waits for it to return, and gives up after a while.

/** How long the picture may be away before the page tells the story in words only. */
const PATIENCE_MS = 3000

export class ContextWatch {
  private readonly canvas: HTMLCanvasElement
  private readonly on: { restored: () => void; gone: () => void }
  /** Runs from the loss until the context is back; without it the context is there. */
  private patience: ReturnType<typeof setTimeout> | null = null

  /**
   * Made after the canvas's renderer: the renderer listens to the same events and must have set itself up
   * again before `restored` draws. The renderer also asks the browser to give the context back.
   */
  constructor(canvas: HTMLCanvasElement, on: { restored: () => void; gone: () => void }) {
    this.canvas = canvas
    this.on = on
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
  }

  /** Whether the context is away: nothing can be drawn. */
  get isLost(): boolean {
    return this.patience !== null
  }

  dispose(): void {
    this.stopWaiting()
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
  }

  private readonly onLost = (): void => {
    this.stopWaiting()
    this.patience = setTimeout(this.on.gone, PATIENCE_MS)
  }

  private readonly onRestored = (): void => {
    this.stopWaiting()
    this.on.restored()
  }

  private stopWaiting(): void {
    if (this.patience !== null) clearTimeout(this.patience)
    this.patience = null
  }
}
