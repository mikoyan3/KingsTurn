// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The Pawn's three plates (design 12.3): the board, the one line of text and the turn message, each as
// its parts in the order they appear. Places and sizes are the reference drawing's
// (docs/thesis/prototypes/how-it-works/reference/plates.mjs), the real texts come from the facts.
import { nth } from '@/shared/lib/nth.ts'
import { BOARD_SIZE } from '@/shared/lib/positionPieces.ts'
import type { ExampleTurn } from '../facts'
import { messageParts, moveLines } from '../positionTexts.ts'
import type { SceneWords } from '../sceneContract.ts'
import {
  drawBoard,
  drawFileLetters,
  drawFoot,
  drawPill,
  drawRankNumbers,
  drawText,
  MARGIN,
  MONO,
  pillWidth,
  type Pen,
} from './plateDrawing.ts'
import { PART_GAP, type PlateScript } from './plateScript.ts'
import { SANS } from './textures.ts'

type Position = ExampleTurn['position']
type Words = SceneWords['plates']

/** The board of plate `board`, and the column right of it. */
const BIG_BOARD = { x: 96, y: 176, size: 384 }
const MOVES = { x: 580, label: 210, first: 268, line: 56, pill: 466, foot: 572 }

export function boardPlate({ fen, movesSoFar }: Position, words: Words['board']): PlateScript {
  const rows = moveLines(movesSoFar)
  /** The parts after the board, by their place in the order. */
  const after = (index: number) => (index + 1) * PART_GAP
  return {
    title: words.title,
    note: words.note,
    parts: [
      {
        at: 0,
        draw: (pen) => {
          drawBoard(pen, fen, BIG_BOARD)
          drawRankNumbers(pen, BIG_BOARD)
          drawFileLetters(pen, BIG_BOARD)
          const style = { font: `600 32px ${SANS}`, colour: pen.look.plate.muted }
          drawText(pen, words.movesLabel, { x: MOVES.x, y: MOVES.label }, style)
        },
      },
      ...rows.map((row, index) => ({
        at: after(index),
        draw: (pen: Pen) => {
          const place = { x: MOVES.x, y: MOVES.first + index * MOVES.line }
          drawText(pen, row, place, { font: `600 42px ${MONO}`, colour: pen.look.plate.text })
        },
      })),
      {
        at: after(rows.length),
        draw: (pen) => {
          const style = { font: `600 34px ${SANS}`, height: 58 }
          drawPill(pen, words.toMove, { x: MOVES.x, y: MOVES.pill }, style)
        },
      },
      {
        at: after(rows.length + 1),
        draw: (pen) => {
          drawFoot(pen, words.foot, { x: MOVES.x, y: MOVES.foot })
        },
      },
    ],
  }
}

/** The board of plate `fen`, its ranks as text, the five other fields and the whole line. */
const SMALL_BOARD = { x: 96, y: 172, size: 304 }
const RANK_TEXTS = { x: 440, line: SMALL_BOARD.size / BOARD_SIZE, drop: 11 }
const FIELDS = { x: 712, meaning: 820, y: 206, line: 56 }
const WHOLE_LINE = {
  x: MARGIN.left,
  y: 516,
  width: 1288,
  height: 76,
  corner: 20,
  text: 84,
  down: 565,
}
/** The blue frame starts once the board is there and stays so long on each rank (design 12.3). */
const SWEEP = { from: PART_GAP, perRank: 0.25 }
const SWEPT = SWEEP.from + BOARD_SIZE * SWEEP.perRank
/** The rank the frame ends on: its text shows both kinds of sign. */
const LAST_LIT_RANK = 6

/** The rank in the blue frame at `seconds` of the plate's clock, or `null` before it comes. */
export function litRankAt(seconds: number): number | null {
  if (seconds < SWEEP.from) return null
  if (seconds >= SWEPT) return LAST_LIT_RANK
  return BOARD_SIZE - Math.floor((seconds - SWEEP.from) / SWEEP.perRank)
}

/** A little long, as it is one part of the plate after the other. */
export function fenPlate({ fen }: Position, words: Words['fen']): PlateScript {
  const [placement = '', ...fields] = fen.split(' ')
  return {
    title: words.title,
    note: words.note,
    parts: [
      {
        at: 0,
        draw: (pen, seconds) => {
          drawBoard(pen, fen, SMALL_BOARD)
          drawRankNumbers(pen, SMALL_BOARD)
          const lit = litRankAt(seconds)
          const { plate, chip } = pen.look
          placement.split('/').forEach((text, index) => {
            const colour = BOARD_SIZE - index === lit ? chip.blue.edge : plate.text
            const y = SMALL_BOARD.y + (index + 0.5) * RANK_TEXTS.line + RANK_TEXTS.drop
            drawText(pen, text, { x: RANK_TEXTS.x, y }, { font: `600 32px ${MONO}`, colour })
          })
          if (lit !== null) frameRank(pen, BOARD_SIZE - lit)
        },
      },
      {
        at: SWEPT,
        draw: (pen) => {
          const { plate, chip } = pen.look
          fields.forEach((field, index) => {
            const y = FIELDS.y + index * FIELDS.line
            const value = { font: `700 32px ${MONO}`, colour: chip.blue.edge }
            const meaning = { font: `500 30px ${SANS}`, colour: plate.text }
            drawText(pen, field, { x: FIELDS.x, y }, value)
            drawText(pen, words.fields[index] ?? '', { x: FIELDS.meaning, y }, meaning)
          })
        },
      },
      {
        at: SWEPT + PART_GAP,
        draw: (pen) => {
          const { x, y, width, height, corner, text, down } = WHOLE_LINE
          const { blue } = pen.look.chip
          pen.context.beginPath()
          pen.context.roundRect(x, y, width, height, corner)
          pen.context.lineWidth = 3
          pen.context.strokeStyle = blue.edge
          pen.context.fillStyle = blue.fill
          pen.context.fill()
          pen.context.stroke()
          drawText(pen, fen, { x: text, y: down }, { font: `600 29px ${MONO}`, colour: blue.text })
        },
      },
    ],
  }
}

/** The blue frame around a rank of the small board, counted from the top. */
function frameRank({ context, look }: Pen, index: number): void {
  const { x, y, size } = SMALL_BOARD
  const height = size / BOARD_SIZE
  context.lineWidth = 6
  context.strokeStyle = look.chip.blue.edge
  context.strokeRect(x - 3, y + index * height - 1, size + 6, height + 2)
}

/** The baselines of the message's three lines; the long FEN stands on a line of its own. */
const MESSAGE_LINES = [218, 372, 462]
const MESSAGE = { font: `600 34px ${MONO}`, fenFont: `600 27px ${MONO}`, pill: 56, foot: 606 }
/** How far the pills stand from their line: around it, or below it for the FEN. */
const PILL_DROP = { inLine: -38, fen: 22 }
/** Between a pill and the words after it. */
const PILL_SPACE = 4

/** A piece of the message at its place on the plate. */
interface Placed {
  text: string
  isBlank: boolean
  x: number
  y: number
  font: string
}

/** Lays the message out as the reference does, with the fonts as they are now. */
function placedMessage({ context }: Pen, position: Position): Placed[] {
  let line = 0
  let x = MARGIN.left
  const placed: Placed[] = []
  for (const { text, isBlank } of messageParts(position)) {
    const baseline = () => nth(MESSAGE_LINES, line)
    if (isBlank) {
      const isFen = text === position.fen
      const font = isFen ? MESSAGE.fenFont : MESSAGE.font
      const y = baseline() + (isFen ? PILL_DROP.fen : PILL_DROP.inLine)
      placed.push({ text, isBlank, x: isFen ? MARGIN.left : x, y, font })
      x += pillWidth(context, text, font) + PILL_SPACE
      continue
    }
    text.split('\n').forEach((words, index) => {
      if (index > 0) {
        line += 1
        x = MARGIN.left
      }
      if (words === '') return
      placed.push({ text: words, isBlank, x, y: baseline(), font: MESSAGE.font })
      context.font = MESSAGE.font
      x += context.measureText(words).width
    })
  }
  return placed
}

export function messagePlate(position: Position, words: Words['message']): PlateScript {
  const blanks = messageParts(position).filter(({ isBlank }) => isBlank)
  return {
    title: words.title,
    note: words.note,
    parts: [
      {
        at: 0,
        draw: (pen) => {
          for (const { text, isBlank, x, y, font } of placedMessage(pen, position)) {
            if (isBlank)
              drawPill(pen, text, { x, y }, { font, height: MESSAGE.pill, isEmpty: true })
            else drawText(pen, text, { x, y }, { font, colour: pen.look.plate.text })
          }
        },
      },
      ...blanks.map((_, index) => ({
        at: (index + 1) * PART_GAP,
        draw: (pen: Pen) => {
          const filled = placedMessage(pen, position).filter(({ isBlank }) => isBlank)[index]
          if (filled === undefined) return
          drawPill(pen, filled.text, filled, { font: filled.font, height: MESSAGE.pill })
        },
      })),
      {
        at: (blanks.length + 1) * PART_GAP,
        draw: (pen) => {
          drawFoot(pen, words.foot, { x: MARGIN.left, y: MESSAGE.foot })
        },
      },
    ],
  }
}
