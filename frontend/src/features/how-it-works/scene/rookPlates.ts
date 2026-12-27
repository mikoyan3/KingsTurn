// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The Rook's four plates (design 12.3): the check, a refused try, the piece that moves and the record of
// the turn, each as its parts in the order they appear. Places and sizes are the reference drawing's
// (docs/thesis/prototypes/how-it-works/reference/plates.mjs), the real texts come from the facts.
import { nth } from '@/shared/lib/nth.ts'
import { BOARD_SIZE, piecesOf, type PlacedPiece } from '@/shared/lib/positionPieces.ts'
import type { ExampleTurn } from '../facts'
import { moveLines } from '../positionTexts.ts'
import { illegalTries, unreadableRequests } from '../record.ts'
import type { SceneWords } from '../sceneContract.ts'
import { CROSS_DISC } from './colours.ts'
import { between } from './motion.ts'
import {
  drawBoard,
  drawCross,
  drawFileLetters,
  drawFoot,
  drawPill,
  drawRankNumbers,
  drawText,
  drawTick,
  FOOT,
  MARGIN,
  MONO,
  pillWidth,
  wrapLines,
  type BoardPiece,
  type Pen,
} from './plateDrawing.ts'
import { inOrder, PART_GAP, type PlateScript } from './plateScript.ts'
import { SANS } from './textures.ts'

type Words = SceneWords['plates']

/** The move as the model wrote it, the checks under it and the tool's answer. */
const WRITTEN = { x: MARGIN.left, y: 180, font: `700 56px ${MONO}`, height: 96 }
const CHECKS = { tick: 80, x: 124, y: 344, line: 66, tickRise: 12, font: `600 38px ${SANS}` }
const ACCEPTED = { x: MARGIN.left, y: 590, font: `700 46px ${MONO}` }

export function legalPlate(
  { move }: Pick<ExampleTurn, 'move'>,
  words: Words['legal'],
): PlateScript {
  const draws: ((pen: Pen) => void)[] = [
    (pen) => {
      drawPill(pen, move.san, WRITTEN, { ...WRITTEN, colour: 'orange' })
    },
    ...words.checks.map((check, index) => (pen: Pen) => {
      const y = CHECKS.y + index * CHECKS.line
      drawTick(pen, { x: CHECKS.tick, y: y - CHECKS.tickRise })
      drawText(pen, check, { x: CHECKS.x, y }, { font: CHECKS.font, colour: pen.look.plate.text })
    }),
    (pen) => {
      drawText(pen, move.result, ACCEPTED, { font: ACCEPTED.font, colour: pen.look.plate.yes })
    },
  ]
  return { title: words.title, note: words.note, parts: inOrder(draws) }
}

/** The try, the refusal under it, and a circle for each try the limit allows. */
const TRIES = { x: MARGIN.left, y: 222, font: `600 36px ${SANS}` }
const TRIED = { x: 250, y: 180, font: `700 42px ${MONO}`, height: 66 }
const REFUSAL = { x: 124, y: 312, line: 50, width: 1210, font: `600 35px ${MONO}` }
const CROSS = { x: 80, y: 300 }
const COUNTER = { x: MARGIN.left, y: 478, font: `600 36px ${SANS}` }
const CIRCLES = { x: 540, y: 466, apart: 74, radius: 26, line: 5 }
/** The plate shows the first try of the turn. */
const TRY = 1

export function refusedPlate(
  { refused, setup }: Pick<ExampleTurn, 'refused' | 'setup'>,
  words: Words['refused'],
): PlateScript {
  const limit = setup.limits.illegalTries
  return {
    title: words.title,
    note: words.note,
    parts: inOrder([
      (pen) => {
        drawText(pen, words.tries, TRIES, { font: TRIES.font, colour: pen.look.plate.muted })
        drawPill(pen, refused.move, TRIED, { ...TRIED, colour: 'orange' })
      },
      (pen) => {
        drawCross(pen, CROSS)
        const { font, line, width, x, y } = REFUSAL
        wrapLines(pen, refused.result, { font, width }).forEach((text, index) => {
          drawText(pen, text, { x, y: y + index * line }, { font, colour: pen.look.plate.text })
        })
      },
      (pen) => {
        const style = { font: COUNTER.font, colour: pen.look.plate.text }
        drawText(pen, words.counter, COUNTER, style)
        for (let index = 0; index < limit; index++) drawCircle(pen, index, { isFilled: false })
      },
      (pen) => {
        drawCircle(pen, TRY - 1, { isFilled: true })
        const place = { x: CIRCLES.x + limit * CIRCLES.apart, y: COUNTER.y }
        const style = { font: COUNTER.font, colour: pen.look.plate.text }
        drawText(pen, words.count(TRY, limit), place, style)
      },
      (pen) => {
        drawFoot(pen, words.foot, FOOT)
      },
    ]),
  }
}

/** The circle of one try, counted from 0: filled once the try is used up. */
function drawCircle(
  { context, look }: Pen,
  index: number,
  { isFilled }: { isFilled: boolean },
): void {
  const { apart, line, radius, x, y } = CIRCLES
  context.beginPath()
  context.arc(x + index * apart, y, radius, 0, 2 * Math.PI)
  if (isFilled) {
    context.fillStyle = CROSS_DISC
    context.fill()
  }
  context.lineWidth = line
  context.strokeStyle = look.plate.no
  context.stroke()
}

/** The board of plate `moves`, and the column right of it. */
const BIG_BOARD = { x: 96, y: 176, size: 384 }
const MOVES = { x: 580, label: 210, first: 264, line: 52, status: 560, font: `600 40px ${MONO}` }
/** The frame around a square lies so far inside it. */
const OUTLINE = { inset: 3, line: 6 }
/** The knight slides once the reader has seen the board as it was (design 12.3). */
const SLIDE = { from: 0.4, seconds: 0.9 }
const ARRIVED = SLIDE.from + SLIDE.seconds

type Played = Pick<ExampleTurn, 'position' | 'move'>

/** The piece that moves: on its square before the move, and on the one it lands on. */
function movedPiece({ position, move }: Played): { from: PlacedPiece; to: PlacedPiece } {
  const pieceOn = (fen: string, on: string) =>
    nth(
      piecesOf(fen).filter(({ square }) => square === on),
      0,
    )
  return {
    from: pieceOn(position.fen, move.uci.slice(0, 2)),
    to: pieceOn(move.fenAfter, move.uci.slice(2, 4)),
  }
}

/**
 * The pieces on the board at `seconds` of the plate's clock: the one that moves is on its way, over all
 * others, and what it takes stays until it arrives.
 */
export function piecesAt(turn: Played, seconds: number): readonly BoardPiece[] {
  if (seconds >= ARRIVED) return piecesOf(turn.move.fenAfter)
  const share = Math.max(0, (seconds - SLIDE.from) / SLIDE.seconds)
  const { from, to } = movedPiece(turn)
  const others = piecesOf(turn.position.fen).filter(({ square }) => square !== from.square)
  const sliding = {
    letter: from.letter,
    x: between(from.x, to.x, share),
    y: between(from.y, to.y, share),
  }
  return [...others, sliding]
}

export function movesPlate(turn: Played, words: Words['moves']): PlateScript {
  const before = moveLines(turn.position.movesSoFar)
  const drawMove = (pen: Pen, text: string, row: number, colour: string) => {
    drawText(
      pen,
      text,
      { x: MOVES.x, y: MOVES.first + row * MOVES.line },
      { font: MOVES.font, colour },
    )
  }
  return {
    title: words.title,
    note: words.note,
    parts: [
      {
        at: 0,
        draw: (pen, seconds) => {
          drawBoard(pen, piecesAt(turn, seconds), BIG_BOARD)
          drawRankNumbers(pen, BIG_BOARD)
          drawFileLetters(pen, BIG_BOARD)
          const style = { font: `600 32px ${SANS}`, colour: pen.look.plate.muted }
          drawText(pen, words.movesLabel, { x: MOVES.x, y: MOVES.label }, style)
          before.forEach((text, row) => {
            drawMove(pen, text, row, pen.look.plate.text)
          })
        },
      },
      {
        at: ARRIVED,
        draw: (pen) => {
          const { from, to } = movedPiece(turn)
          for (const square of [from, to]) outlineSquare(pen, square)
        },
      },
      {
        at: ARRIVED + PART_GAP,
        draw: (pen) => {
          drawMove(pen, playedMove(turn), before.length, pen.look.chip.orange.edge)
        },
      },
      {
        at: ARRIVED + 2 * PART_GAP,
        draw: (pen) => {
          const style = { font: `600 36px ${SANS}`, colour: pen.look.plate.text }
          drawText(pen, words.status, { x: MOVES.x, y: MOVES.status }, style)
        },
      },
    ],
  }
}

/** The move of the turn with its number: "5. Nxe5". */
function playedMove({ position, move }: Played): string {
  return nth(moveLines([move.san], position.moveNumber), 0)
}

function outlineSquare({ context, look }: Pen, { x, y }: PlacedPiece): void {
  const side = BIG_BOARD.size / BOARD_SIZE
  const { inset, line } = OUTLINE
  context.lineWidth = line
  context.lineJoin = 'miter'
  context.strokeStyle = look.chip.orange.edge
  context.strokeRect(
    BIG_BOARD.x + x * side + inset,
    BIG_BOARD.y + y * side + inset,
    side - 2 * inset,
    side - 2 * inset,
  )
}

/** The rows of the record: what is stored, its value, and the thin line above each but the first. */
const ROWS = { y: 218, line: 68, name: `500 35px ${SANS}`, value: `600 36px ${MONO}`, valueX: 470 }
const SEPARATOR = { above: 46, width: 2 }
const TOOL_PILL = { rise: 38, space: 12, font: `600 29px ${MONO}`, height: 52 }

export function recordedPlate(turn: ExampleTurn, words: Words['recorded']): PlateScript {
  const { rows } = words
  const value = (text: string) => (pen: Pen, y: number) => {
    drawText(pen, text, { x: ROWS.valueX, y }, { font: ROWS.value, colour: pen.look.plate.text })
  }
  const record: [name: string, drawValue: (pen: Pen, y: number) => void][] = [
    [rows.move, value(`${playedMove(turn)} (${turn.move.uci})`)],
    [rows.modelCalls, value(String(turn.calls.length))],
    [
      rows.toolCalls,
      (pen, y) => {
        drawToolPills(pen, turn.toolCalls, y - TOOL_PILL.rise)
      },
    ],
    [rows.illegalTries, value(String(illegalTries(turn)))],
    [rows.unreadable, value(String(unreadableRequests(turn)))],
  ]
  return {
    title: words.title,
    note: words.note,
    parts: inOrder([
      ...record.map(([name, drawValue], index) => (pen: Pen) => {
        const y = ROWS.y + index * ROWS.line
        if (index > 0) drawSeparator(pen, y - SEPARATOR.above)
        const style = { font: ROWS.name, colour: pen.look.plate.muted }
        drawText(pen, name, { x: MARGIN.left, y }, style)
        drawValue(pen, y)
      }),
      (pen) => {
        drawFoot(pen, words.foot, FOOT)
      },
    ]),
  }
}

/** The tools that were called, one pill after the other. */
function drawToolPills(pen: Pen, toolCalls: ExampleTurn['toolCalls'], y: number): void {
  let x = ROWS.valueX
  for (const { name } of toolCalls) {
    drawPill(pen, name, { x, y }, TOOL_PILL)
    x += pillWidth(pen.context, name, TOOL_PILL.font) + TOOL_PILL.space
  }
}

function drawSeparator({ context, look }: Pen, y: number): void {
  context.lineWidth = SEPARATOR.width
  context.strokeStyle = look.plate.line
  context.beginPath()
  context.moveTo(MARGIN.left, y)
  context.lineTo(MARGIN.right, y)
  context.stroke()
}
