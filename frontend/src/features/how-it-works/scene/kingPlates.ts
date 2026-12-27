// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The King's three plates (design 12.3): the evaluation of every position, what each move cost, and both
// accuracies, each as its parts in the order they appear. Places and sizes are the reference drawing's
// (docs/thesis/prototypes/how-it-works/reference/plates.mjs), the numbers come from the facts.
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'
import { nth } from '@/shared/lib/nth.ts'
import type { Evaluation, ExampleTurn } from '../facts'
import { exampleMoveIndex } from '../gameEnd.ts'
import { cost, fromWhiteSide, judgedMoves, moveClassOf, type Judged } from '../judgedMoves.ts'
import type { SceneWords } from '../sceneContract.ts'
import { between, progress } from './motion.ts'
import { drawFoot, drawText, FOOT, MARGIN, MONO, type Pen, type Place } from './plateDrawing.ts'
import { PART_GAP, type PlateScript } from './plateScript.ts'
import { HEADING, SANS } from './textures.ts'

type Words = SceneWords['plates']
type JudgedGame = Pick<ExampleTurn, 'game' | 'referee'>

/** The axis of plate `positions`: from left to right, a pawn's height, 0, and the line where White mates. */
const AXIS = { left: 270, right: 1330, pawn: 100, zero: 470, mate: 206 }
/** The lines across, one for each so many pawns ahead, begin a little left of the axis. */
const LINES = { pawns: [0, 1, 2], before: 20, width: 2 }
const SCALE = { font: `600 28px ${SANS}`, before: 34, drop: 10, mateBefore: 30 }
const CURVE = { width: 6, dot: 10, start: PART_GAP, duration: 2.4 }
/** The names of the moves stand in two rows, so that they do not touch. */
const NAMES = { rows: [548, 586], font: `600 28px ${MONO}`, bold: `800 28px ${MONO}` }

/** The height of an Evaluation from White's side. The top line says that White mates, and there is none for Black. */
function heightOf(evaluation: Evaluation): number {
  if ('mate' in evaluation) {
    if (evaluation.mate < 0)
      throw new RangeError(
        `The plate "positions" has no line for a mate by Black, and the facts have one in ${String(-evaluation.mate)}: draw one in kingPlates.ts`,
      )
    return AXIS.mate
  }
  return AXIS.zero - (evaluation.centipawns / 100) * AXIS.pawn
}

/** The points of the line, from left to right: the evaluation before each move, and the mate at the end. */
export function evaluationPoints(turn: JudgedGame): Place[] {
  const heights = judgedMoves(turn).map(({ side, judgement }) =>
    heightOf(fromWhiteSide(judgement.bestEvaluation, side)),
  )
  const apart = (AXIS.right - AXIS.left) / heights.length
  return [...heights, AXIS.mate].map((y, index) => ({ x: AXIS.left + index * apart, y }))
}

/** The line as far as it is drawn, at `share` of its way across from 0 to 1: its last point may lie between two. */
export function lineUpTo(points: readonly Place[], share: number): Place[] {
  const x = between(nth(points, 0).x, nth(points, points.length - 1).x, share)
  const passed = points.filter((point) => point.x <= x)
  const last = nth(passed, passed.length - 1)
  const next = points[passed.length]
  if (next === undefined || x === last.x) return passed
  return [...passed, { x, y: between(last.y, next.y, (x - last.x) / (next.x - last.x)) }]
}

export function positionsPlate(
  turn: JudgedGame & Pick<ExampleTurn, 'move'>,
  words: Words['positions'],
): PlateScript {
  const points = evaluationPoints(turn)
  return {
    title: words.title,
    note: words.note,
    parts: [
      {
        at: 0,
        draw: (pen) => {
          drawAxis(pen, words.mate)
          drawNames(pen, turn, points)
        },
      },
      {
        at: CURVE.start,
        takes: CURVE.duration,
        draw: (pen, seconds) => {
          drawCurve(pen, points, progress(CURVE, seconds))
        },
      },
    ],
  }
}

/** The lines across with their numbers, and the words at the top one. */
function drawAxis(pen: Pen, mate: string): void {
  const { context, look } = pen
  const style = { font: SCALE.font, colour: look.plate.muted, align: 'right' } as const
  context.strokeStyle = look.plate.line
  context.lineWidth = LINES.width
  for (const pawns of LINES.pawns) {
    const y = AXIS.zero - pawns * AXIS.pawn
    context.beginPath()
    context.moveTo(AXIS.left - LINES.before, y)
    context.lineTo(AXIS.right, y)
    context.stroke()
    const text = pawns === 0 ? '0' : `+${String(pawns)}`
    drawText(pen, text, { x: AXIS.left - SCALE.before, y: y + SCALE.drop }, style)
  }
  drawText(pen, mate, { x: AXIS.left - SCALE.mateBefore, y: AXIS.mate + SCALE.drop }, style)
}

/** The moves, each under the stretch of the line that it changed; the example's own and its answer stand out. */
function drawNames(
  pen: Pen,
  { game, move }: Pick<ExampleTurn, 'game' | 'move'>,
  points: readonly Place[],
): void {
  const example = exampleMoveIndex({ game, move })
  const { text, muted } = pen.look.plate
  game.moves.forEach(({ san }, index) => {
    const isBold = index === example || index === example + 1
    const place = {
      x: (nth(points, index).x + nth(points, index + 1).x) / 2,
      y: nth(NAMES.rows, index % NAMES.rows.length),
    }
    const font = isBold ? NAMES.bold : NAMES.font
    drawText(pen, san, place, { font, colour: isBold ? text : muted, align: 'center' })
  })
}

/** The line with a dot at every point it has reached. */
function drawCurve({ context, look }: Pen, points: readonly Place[], share: number): void {
  const line = lineUpTo(points, share)
  context.strokeStyle = look.plate.yes
  context.fillStyle = look.plate.yes
  context.lineWidth = CURVE.width
  context.lineJoin = 'round'
  context.beginPath()
  for (const { x, y } of line) context.lineTo(x, y)
  context.stroke()
  const reached = nth(line, line.length - 1).x
  for (const { x, y } of points) {
    if (x > reached) break
    context.beginPath()
    context.arc(x, y, CURVE.dot, 0, 2 * Math.PI)
    context.fill()
  }
}

/** Where the column of each side begins, on plates `costs` and `accuracy`. */
const COLUMNS = { white: MARGIN.left, black: 730 }

/** A row of plate `costs`: its number, the move, its cost and the badge of its class. */
const COSTS = {
  side: { y: 190, font: `600 32px ${SANS}` },
  first: 246,
  line: 58,
  /** So long after the row before it, in seconds. */
  apart: 0.12,
  number: `600 32px ${SANS}`,
  move: { after: 52, font: `600 36px ${MONO}` },
  cost: { end: 300, font: `500 34px ${MONO}` },
}
const BADGE = {
  after: 330,
  padding: 20,
  rise: 34,
  height: 46,
  font: `700 28px ${SANS}`,
  textRise: 1,
}

export function costsPlate(turn: JudgedGame, words: Words['costs']): PlateScript {
  return {
    title: words.title,
    note: words.note,
    parts: [
      {
        at: 0,
        draw: (pen) => {
          const style = { font: COSTS.side.font, colour: pen.look.plate.muted }
          for (const side of ['white', 'black'] as const)
            drawText(pen, words[side], { x: COLUMNS[side], y: COSTS.side.y }, style)
        },
      },
      ...judgedMoves(turn).map((judged, index) => ({
        at: index * COSTS.apart,
        draw: (pen: Pen) => {
          drawCost(pen, judged, words.classes)
        },
      })),
    ],
  }
}

/** One move with its cost, in the column of its side. */
function drawCost(
  pen: Pen,
  { number, san, side, judgement }: Judged,
  classes: Words['costs']['classes'],
): void {
  const { text, muted } = pen.look.plate
  const x = side === 'White' ? COLUMNS.white : COLUMNS.black
  const y = COSTS.first + (number - 1) * COSTS.line
  drawText(pen, `${String(number)}.`, { x, y }, { font: COSTS.number, colour: muted })
  drawText(pen, san, { x: x + COSTS.move.after, y }, { font: COSTS.move.font, colour: text })
  const costStyle = { font: COSTS.cost.font, colour: text, align: 'right' } as const
  drawText(pen, cost(judgement.loss), { x: x + COSTS.cost.end, y }, costStyle)

  const moveClass = moveClassOf(judgement)
  const { symbol } = MOVE_CLASSES[moveClass]
  const word = classes[moveClass]
  drawBadge(pen, symbol === null ? word : `${symbol} ${word}`, {
    x: x + BADGE.after,
    y,
    ...pen.look.moveClasses[moveClass],
  })
}

/** The class of a move on its own colour; `y` is the line its row stands on. */
function drawBadge(
  pen: Pen,
  words: string,
  { x, y, fill, text }: Place & { fill: string; text: string },
): void {
  const { context } = pen
  context.font = BADGE.font
  const width = context.measureText(words).width + 2 * BADGE.padding
  context.beginPath()
  context.roundRect(x, y - BADGE.rise, width, BADGE.height, BADGE.height / 2)
  context.fillStyle = fill
  context.fill()
  const place = { x: x + BADGE.padding, y: y - BADGE.textRise }
  drawText(pen, words, place, { font: BADGE.font, colour: text })
}

const ACCURACY = {
  side: { y: 222, font: `600 38px ${SANS}` },
  number: { y: 390, font: `800 170px ${HEADING}` },
}
/** The bars under the two numbers grow once these are there. */
const BAR = { y: 440, width: 600, height: 28, start: PART_GAP, duration: 1.2 }

export function accuracyPlate(
  { referee }: Pick<ExampleTurn, 'referee'>,
  words: Words['accuracy'],
): PlateScript {
  const sides = ['white', 'black'] as const
  return {
    title: words.title,
    note: words.note,
    parts: [
      {
        at: 0,
        draw: (pen) => {
          const { text, muted } = pen.look.plate
          for (const side of sides) {
            const x = COLUMNS[side]
            const { accuracy } = referee[side]
            const { side: name, number } = ACCURACY
            drawText(pen, words[side], { x, y: name.y }, { font: name.font, colour: muted })
            const style = { font: number.font, colour: text }
            drawText(pen, accuracy.toFixed(1), { x, y: number.y }, style)
          }
        },
      },
      {
        at: BAR.start,
        draw: (pen, seconds) => {
          const grown = progress(BAR, seconds)
          for (const side of sides) {
            drawBar(pen, COLUMNS[side], { share: 1, colour: pen.look.plate.line })
            const share = (referee[side].accuracy / 100) * grown
            drawBar(pen, COLUMNS[side], { share, colour: pen.look.plate.yes })
          }
        },
      },
      {
        at: BAR.start + BAR.duration,
        draw: (pen) => {
          drawFoot(pen, words.foot, FOOT)
        },
      },
    ],
  }
}

/** A round bar that fills `share` of the full width. */
function drawBar(
  { context }: Pen,
  x: number,
  { share, colour }: { share: number; colour: string },
): void {
  context.beginPath()
  context.roundRect(x, BAR.y, BAR.width * share, BAR.height, BAR.height / 2)
  context.fillStyle = colour
  context.fill()
}
