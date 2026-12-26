// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// What the plates are drawn with (design 12.1): frame, words, pills and a chess board, copied from the
// reference drawing (docs/thesis/prototypes/how-it-works/reference/plates.mjs). Every place and size is
// in the pixels of its 1400 × 644 canvas.
import { squareXY } from '@/shared/lib/boardSquares.ts'
import { BOARD, type Look } from './colours.ts'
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
const FOOT_FONT = `500 32px ${SANS}`
const PILL = { padding: 24, dashes: [10, 8] }
const SQUARES = 8
const FILES = 'abcdefgh'
/** The signs of the chess pieces, by their letter in a FEN. */
const SIGNS: Readonly<Record<string, string>> = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
}

/** What a part of a plate draws with. */
export interface Pen {
  context: CanvasRenderingContext2D
  look: Look
}

interface Place {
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

/** Writes one line and says how wide it is. */
export function drawText(
  { context }: Pen,
  text: string,
  { x, y }: Place,
  { font, colour, align = 'left' }: { font: string; colour: string; align?: CanvasTextAlign },
): number {
  context.font = font
  context.fillStyle = colour
  context.textAlign = align
  context.textBaseline = 'alphabetic'
  context.fillText(text, x, y)
  return context.measureText(text).width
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

/** A blue pill around `text`: filled with it, or an empty dashed one of the same size. */
export function drawPill(
  { context, look }: Pen,
  text: string,
  { x, y }: Place,
  { font, height, isEmpty = false }: { font: string; height: number; isEmpty?: boolean },
): void {
  const { blue } = look.chip
  const width = pillWidth(context, text, font)
  context.beginPath()
  context.roundRect(x, y, width, height, height / 2)
  context.lineWidth = EDGE
  context.strokeStyle = blue.edge
  if (isEmpty) {
    context.setLineDash(PILL.dashes)
    context.stroke()
    context.setLineDash([])
    return
  }
  context.fillStyle = blue.fill
  context.fill()
  context.stroke()
  context.fillStyle = blue.text
  context.textAlign = 'left'
  context.textBaseline = 'middle'
  context.fillText(text, x + PILL.padding, y + height / 2 + 2)
}

export function pillWidth(context: CanvasRenderingContext2D, text: string, font: string): number {
  context.font = font
  return context.measureText(text).width + 2 * PILL.padding
}

/** The position of `fen` on a board of `size`, its top left corner at `x`, `y`. */
export function drawBoard(
  { context }: Pen,
  fen: string,
  { x, y, size }: Place & { size: number },
): void {
  const square = size / SQUARES
  for (let rank = 0; rank < SQUARES; rank++) {
    for (let file = 0; file < SQUARES; file++) {
      context.fillStyle = (rank + file) % 2 === 1 ? BOARD.dark : BOARD.light
      context.fillRect(x + file * square, y + rank * square, square, square)
    }
  }
  context.font = `${String(Math.round(square * 0.84))}px ${PIECES}`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineWidth = square * 0.07
  context.lineJoin = 'round'
  for (const { at, letter } of piecesOf(fen)) {
    const [file, rank] = squareXY(at)
    const isWhite = letter === letter.toUpperCase()
    const sign = SIGNS[letter.toLowerCase()] ?? ''
    const across = x + (file + 0.5) * square
    const down = y + (rank + 0.54) * square
    context.strokeStyle = isWhite ? BOARD.black : BOARD.blackEdge
    context.fillStyle = isWhite ? BOARD.white : BOARD.black
    context.strokeText(sign, across, down)
    context.fillText(sign, across, down)
  }
}

/** The numbers of the ranks left of a board, their ends at `x`. */
export function drawRankNumbers(pen: Pen, { x, y, size }: Place & { size: number }): void {
  const square = size / SQUARES
  const style = { font: `600 26px ${SANS}`, colour: pen.look.plate.muted, align: 'right' } as const
  for (let rank = 0; rank < SQUARES; rank++)
    drawText(pen, String(SQUARES - rank), { x, y: y + (rank + 0.5) * square + 9 }, style)
}

/** The letters of the files under a board. */
export function drawFileLetters(pen: Pen, { x, y, size }: Place & { size: number }): void {
  const square = size / SQUARES
  const style = { font: `600 26px ${SANS}`, colour: pen.look.plate.muted, align: 'center' } as const
  for (let file = 0; file < SQUARES; file++)
    drawText(pen, FILES.charAt(file), { x: x + (file + 0.5) * square, y: y + size + 28 }, style)
}

/** The pieces of a FEN: each letter with its square. */
function piecesOf(fen: string): { at: string; letter: string }[] {
  const [placement = ''] = fen.split(' ')
  return placement.split('/').flatMap((row, index) => {
    let file = 0
    const pieces: { at: string; letter: string }[] = []
    for (const sign of row) {
      if (/\d/.test(sign)) file += Number(sign)
      else pieces.push({ at: `${FILES.charAt(file++)}${String(SQUARES - index)}`, letter: sign })
    }
    return pieces
  })
}
