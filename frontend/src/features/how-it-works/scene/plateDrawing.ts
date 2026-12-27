// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// What the plates are drawn with (design 12.1): frame, words, pills and a chess board, copied from the
// reference drawing (docs/thesis/prototypes/how-it-works/reference/plates.mjs). Every place and size is
// in the pixels of its 1400 × 644 canvas.
import { BOARD_SIZE, PIECE_GLYPHS, type PlacedPiece } from '@/shared/lib/positionPieces.ts'
import { BOARD, CROSS_DISC, TICK_LINE, type Look } from './colours.ts'
import { HEADING, SANS } from './textures.ts'

/** A plate's canvas in full quality. */
export const PLATE_CANVAS = { width: 1400, height: 644 }
/** Where the words of a plate begin and end across it. */
export const MARGIN = { left: 56, right: 1344 }

/** Real texts on a plate are monospace (design 12.1). */
export const MONO = "'Cascadia Mono', Consolas, ui-monospace, monospace"
/** Fonts that draw the chess pieces as plain signs. */
const PIECES = "'Segoe UI Symbol', 'Noto Sans Symbols 2', 'DejaVu Sans', sans-serif"

/** The thin edge of every plate and pill, in canvas pixels. */
export const EDGE = 3
const CORNER = 40
const TITLE = { y: 92, font: `700 60px ${HEADING}` }
const NOTE = { y: 140, font: `500 34px ${SANS}` }
/** Where the foot line of a plate stands, unless its drawing says otherwise. */
export const FOOT = { x: MARGIN.left, y: 606 }
const FOOT_FONT = `500 32px ${SANS}`
const PILL = { padding: 24, dashes: [10, 8] }
const FILES = 'abcdefgh'
/** A chess piece in its square, in squares: its size, how far down its middle is, and its edge. */
const GLYPH_BOX = { size: 0.84, middle: 0.54, edge: 0.07 }
const COORDINATE_FONT = `600 26px ${SANS}`
/** The numbers end so far left of the board; both kinds stand on a line so far below their place. */
const COORDINATE = { left: 12, numberDrop: 9, letterDrop: 28 }

/** What a part of a plate draws with. */
export interface Pen {
  context: CanvasRenderingContext2D
  look: Look
}

/** A place on a plate's canvas, in its pixels. */
export interface Place {
  x: number
  y: number
}

/** A solid plate with a thin edge that fills its canvas. */
export function drawFrame(
  { context, look }: Pen,
  { width, height }: { width: number; height: number },
  corner = CORNER,
): void {
  context.beginPath()
  context.roundRect(EDGE, EDGE, width - 2 * EDGE, height - 2 * EDGE, corner)
  context.fillStyle = look.plate.fill
  context.fill()
  context.lineWidth = EDGE
  context.strokeStyle = look.plate.edge
  context.stroke()
}

/** Writes one line; `y` is the line it stands on. */
export function drawText(
  { context }: Pen,
  text: string,
  { x, y }: Place,
  { font, colour, align = 'left' }: { font: string; colour: string; align?: CanvasTextAlign },
): void {
  context.font = font
  context.fillStyle = colour
  context.textAlign = align
  context.textBaseline = 'alphabetic'
  context.fillText(text, x, y)
}

/** The frame of a plate with its title and the note under it. */
export function drawHead(pen: Pen, { title, note }: { title: string; note: string }): void {
  const { plate } = pen.look
  drawFrame(pen, PLATE_CANVAS)
  drawText(pen, title, { x: MARGIN.left, y: TITLE.y }, { font: TITLE.font, colour: plate.text })
  drawText(pen, note, { x: MARGIN.left, y: NOTE.y }, { font: NOTE.font, colour: plate.muted })
}

/** The muted line at the foot of a plate. */
export function drawFoot({ context, look }: Pen, text: string, { x, y }: Place): void {
  context.font = FOOT_FONT
  context.fillStyle = look.plate.muted
  context.textAlign = 'left'
  context.textBaseline = 'alphabetic'
  // Another font than the app's must not push the line over the edge.
  context.fillText(text, x, y, MARGIN.right - x)
}

/** `text` in lines of at most `width`; a line break in it starts a new line. */
export function wrapLines(
  { context }: Pen,
  text: string,
  { font, width }: { font: string; width: number },
): string[] {
  context.font = font
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = []
    let line = ''
    for (const word of paragraph.split(' ')) {
      const longer = line === '' ? word : `${line} ${word}`
      if (line !== '' && context.measureText(longer).width > width) {
        lines.push(line)
        line = word
      } else line = longer
    }
    return [...lines, line]
  })
}

/** A box around something on a plate, blue unless the model wrote what is in it. */
export function drawBox(
  { context, look }: Pen,
  { x, y, width, height }: Place & { width: number; height: number },
  {
    corner,
    isFilled,
    colour = 'blue',
  }: { corner: number; isFilled: boolean; colour?: keyof Look['chip'] },
): void {
  const chip = look.chip[colour]
  context.beginPath()
  context.roundRect(x, y, width, height, corner)
  if (isFilled) {
    context.fillStyle = chip.fill
    context.fill()
  }
  context.lineWidth = EDGE
  context.strokeStyle = chip.edge
  context.stroke()
}

/** Filled with its text, still empty with a dashed edge, or ruled out: a muted dashed edge around its text. */
type PillState = 'filled' | 'empty' | 'out'

/** A pill around `text`, blue unless the model plays with it. */
export function drawPill(
  { context, look }: Pen,
  text: string,
  { x, y }: Place,
  {
    font,
    height,
    state = 'filled',
    colour = 'blue',
  }: { font: string; height: number; state?: PillState; colour?: keyof Look['chip'] },
): void {
  const chip = look.chip[colour]
  const width = pillWidth(context, text, font)
  context.beginPath()
  context.roundRect(x, y, width, height, height / 2)
  context.lineWidth = EDGE
  context.strokeStyle = state === 'out' ? look.plate.muted : chip.edge
  if (state === 'filled') {
    context.fillStyle = chip.fill
    context.fill()
  } else context.setLineDash(PILL.dashes)
  context.stroke()
  context.setLineDash([])
  if (state === 'empty') return
  context.fillStyle = state === 'out' ? look.plate.text : chip.text
  context.textAlign = 'left'
  context.textBaseline = 'middle'
  context.fillText(text, x + PILL.padding, y + height / 2 + 2)
}

export function pillWidth(context: CanvasRenderingContext2D, text: string, font: string): number {
  context.font = font
  return context.measureText(text).width + 2 * PILL.padding
}

/** The disc of a tick or a cross, and its line. */
const MARK = { radius: 23, line: 6 }
/** The strokes of both, each by its corners from the disc's middle. */
const TICK = [
  [
    [-10, 1],
    [-2, 9],
    [11, -8],
  ],
] as const
const CROSS = [
  [
    [-8, -8],
    [8, 8],
  ],
  [
    [8, -8],
    [-8, 8],
  ],
] as const

/** A tick on a green disc around `x`, `y`: this holds. */
function drawTick(pen: Pen, place: Place): void {
  drawMark(pen, place, { disc: pen.look.plate.yes, strokes: TICK })
}

/** A cross on a red disc around `x`, `y`: this does not hold. */
export function drawCross(pen: Pen, place: Place): void {
  drawMark(pen, place, { disc: CROSS_DISC, strokes: CROSS })
}

function drawMark(
  { context }: Pen,
  { x, y }: Place,
  { disc, strokes }: { disc: string; strokes: typeof TICK | typeof CROSS },
): void {
  context.beginPath()
  context.arc(x, y, MARK.radius, 0, 2 * Math.PI)
  context.fillStyle = disc
  context.fill()
  context.beginPath()
  for (const [[startAcross, startDown], ...corners] of strokes) {
    context.moveTo(x + startAcross, y + startDown)
    for (const [across, down] of corners) context.lineTo(x + across, y + down)
  }
  context.lineWidth = MARK.line
  context.lineCap = 'round'
  context.lineJoin = 'miter'
  context.strokeStyle = TICK_LINE
  context.stroke()
  context.lineCap = 'butt'
}

/** Lines with a tick each, one under the other: what holds. `y` is the line the first one stands on. */
export function checkDraws(
  checks: readonly string[],
  {
    tick,
    x,
    y,
    line,
    tickRise,
    font,
  }: Place & Record<'tick' | 'line' | 'tickRise', number> & { font: string },
): ((pen: Pen) => void)[] {
  return checks.map((check, index) => (pen) => {
    const down = y + index * line
    drawTick(pen, { x: tick, y: down - tickRise })
    drawText(pen, check, { x, y: down }, { font, colour: pen.look.plate.text })
  })
}

/** The line of an arrow, and its head: how far ahead of the end, how long, and how wide in radians. */
const ARROW = { line: 6, ahead: 4, head: 24, spread: 0.5 }

/** An arrow that ends at `to`. */
export function drawArrow({ context, look }: Pen, from: Place, to: Place): void {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  /** The place so far from the end, in the direction `towards`. */
  const off = (distance: number, towards: number) =>
    [to.x + distance * Math.cos(towards), to.y + distance * Math.sin(towards)] as const
  context.strokeStyle = look.plate.text
  context.fillStyle = look.plate.text
  context.lineWidth = ARROW.line
  context.beginPath()
  context.moveTo(from.x, from.y)
  context.lineTo(to.x, to.y)
  context.stroke()
  context.beginPath()
  context.moveTo(...off(ARROW.ahead, angle))
  context.lineTo(...off(-ARROW.head, angle - ARROW.spread))
  context.lineTo(...off(-ARROW.head, angle + ARROW.spread))
  context.closePath()
  context.fill()
}

/** A piece on a board. One on its way between two squares has a broken place. */
export type BoardPiece = Pick<PlacedPiece, 'letter' | 'x' | 'y'>

/** `pieces` on a board of `size`, its top left corner at `x`, `y`; a later piece lies over an earlier one. */
export function drawBoard(
  { context }: Pen,
  pieces: readonly BoardPiece[],
  { x, y, size }: Place & { size: number },
): void {
  const square = size / BOARD_SIZE
  for (let rank = 0; rank < BOARD_SIZE; rank++) {
    for (let file = 0; file < BOARD_SIZE; file++) {
      context.fillStyle = (rank + file) % 2 === 1 ? BOARD.dark : BOARD.light
      context.fillRect(x + file * square, y + rank * square, square, square)
    }
  }
  context.font = `${String(Math.round(square * GLYPH_BOX.size))}px ${PIECES}`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineWidth = square * GLYPH_BOX.edge
  context.lineJoin = 'round'
  for (const { letter, x: file, y: rank } of pieces) {
    const isWhite = letter === letter.toUpperCase()
    const sign = PIECE_GLYPHS[letter.toLowerCase()] ?? ''
    const across = x + (file + 0.5) * square
    const down = y + (rank + GLYPH_BOX.middle) * square
    context.strokeStyle = isWhite ? BOARD.black : BOARD.blackEdge
    context.fillStyle = isWhite ? BOARD.white : BOARD.black
    context.strokeText(sign, across, down)
    context.fillText(sign, across, down)
  }
}

/** The numbers of the ranks, left of a board. */
export function drawRankNumbers(pen: Pen, { x, y, size }: Place & { size: number }): void {
  const square = size / BOARD_SIZE
  const style = { font: COORDINATE_FONT, colour: pen.look.plate.muted, align: 'right' } as const
  for (let rank = 0; rank < BOARD_SIZE; rank++) {
    const down = y + (rank + 0.5) * square + COORDINATE.numberDrop
    drawText(pen, String(BOARD_SIZE - rank), { x: x - COORDINATE.left, y: down }, style)
  }
}

/** The letters of the files, under a board. */
export function drawFileLetters(pen: Pen, { x, y, size }: Place & { size: number }): void {
  const square = size / BOARD_SIZE
  const style = { font: COORDINATE_FONT, colour: pen.look.plate.muted, align: 'center' } as const
  for (let file = 0; file < BOARD_SIZE; file++) {
    const across = x + (file + 0.5) * square
    drawText(pen, FILES.charAt(file), { x: across, y: y + size + COORDINATE.letterDrop }, style)
  }
}
