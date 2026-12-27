// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The order in which the parts of a plate appear (design 12.3), on the plate's own clock: seconds from
// the moment its first part comes.
import { drawHead, PLATE_CANVAS, type Pen } from './plateDrawing.ts'

/** Unless a time is given, the parts come so far apart, and each fades in over so long. */
export const PART_GAP = 0.35
const PART_FADE = 0.3

interface PlatePart {
  /** When it comes, in seconds of the plate's clock. */
  at: number
  /** How long it goes on changing, where the plate has to wait for it: longer than it takes to fade in. */
  takes?: number
  /** Draws it as it is at `seconds` of the plate's clock. */
  draw: (pen: Pen, seconds: number) => void
}

/** Everything on a plate: its title and note, there from the start, and its parts in their order. */
export interface PlateScript {
  title: string
  note: string
  parts: readonly PlatePart[]
}

/** The parts that `draws` draw, each {@link PART_GAP} after the one before it. */
export function inOrder(draws: readonly PlatePart['draw'][]): PlatePart[] {
  return draws.map((draw, index) => ({ at: index * PART_GAP, draw }))
}

/** How long it takes until every part is there. */
export function lengthOf({ parts }: PlateScript): number {
  return Math.max(...parts.map(({ at, takes = PART_FADE }) => at + takes))
}

/** Draws a plate as it is at `seconds` of its clock. Without fades a part is there or not yet. */
export function drawPlate(
  pen: Pen,
  script: PlateScript,
  { seconds, fades }: { seconds: number; fades: boolean },
): void {
  const { context } = pen
  context.clearRect(0, 0, PLATE_CANVAS.width, PLATE_CANVAS.height)
  drawHead(pen, script)
  for (const { at, draw } of script.parts) {
    if (seconds < at) continue
    context.globalAlpha = fades ? Math.min((seconds - at) / PART_FADE, 1) : 1
    draw(pen, seconds)
  }
  context.globalAlpha = 1
}
