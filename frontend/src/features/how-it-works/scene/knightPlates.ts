// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The Knight's three plates (design 12.3): the request that is read, the tool it names and the facts that
// tool answers with, each as its parts in the order they appear. Places and sizes are the reference
// drawing's (docs/thesis/prototypes/how-it-works/reference/plates.mjs), the real texts come from the facts.
import { nth } from '@/shared/lib/nth.ts'
import { piecesOf } from '@/shared/lib/positionPieces.ts'
import type { ExampleTurn } from '../facts'
import type { SceneWords } from '../sceneContract.ts'
import {
  drawArrow,
  drawBoard,
  drawBox,
  drawFoot,
  drawPill,
  drawText,
  drawTick,
  FOOT,
  MARGIN,
  MONO,
  pillWidth,
  wrapLines,
  type Pen,
} from './plateDrawing.ts'
import { inOrder, PART_GAP, type PlateScript } from './plateScript.ts'
import { SANS } from './textures.ts'

type Words = SceneWords['plates']

const FULL_WIDTH = MARGIN.right - MARGIN.left

/** The request in its box, and the checks under it. */
const REQUEST_BOX = { x: MARGIN.left, y: 176, width: FULL_WIDTH, height: 150 }
const REQUEST = { x: 84, y: 222, line: 42, corner: 20, font: `600 33px ${MONO}` }
const CHECKS = { tick: 80, x: 124, y: 390, line: 62, tickRise: 12, font: `600 36px ${SANS}` }

/** The request as KingsTurn reads it: the provider leaves the closing tag out, KingsTurn adds it back. */
export function requestLines({ model, setup }: Pick<ExampleTurn, 'model' | 'setup'>): string[] {
  const answer = model.answers[0]
  const opening = setup.stop.replace('/', '')
  return [...answer.slice(answer.indexOf(opening)).trimEnd().split('\n'), setup.stop]
}

export function readablePlate(turn: ExampleTurn, words: Words['readable']): PlateScript {
  const draws: ((pen: Pen) => void)[] = [
    (pen) => {
      drawBox(pen, REQUEST_BOX, { corner: REQUEST.corner, isFilled: true, colour: 'orange' })
      const style = { font: REQUEST.font, colour: pen.look.chip.orange.text }
      requestLines(turn).forEach((line, index) => {
        drawText(pen, line, { x: REQUEST.x, y: REQUEST.y + index * REQUEST.line }, style)
      })
    },
    ...words.checks.map((check, index) => (pen: Pen) => {
      const y = CHECKS.y + index * CHECKS.line
      drawTick(pen, { x: CHECKS.tick, y: y - CHECKS.tickRise })
      drawText(pen, check, { x: CHECKS.x, y }, { font: CHECKS.font, colour: pen.look.plate.text })
    }),
    (pen) => {
      drawFoot(pen, words.foot, FOOT)
    },
  ]
  return {
    title: words.title,
    note: words.note,
    parts: inOrder(draws),
  }
}

/** The tools on offer as pills in rows; all but the one asked for are faint. */
const PILLS = { y: 176, row: 82, space: 32, faint: 0.45, font: `600 32px ${MONO}`, height: 58 }
/** The arrow from the pill down to the box, how far it stays from the pill, and how long it grows. */
const DOWN = { below: 6, to: 400, at: 2 * PART_GAP, grows: 0.4 }
const TOOL_BOX = { x: MARGIN.left, y: 420, width: FULL_WIDTH, height: 110 }
const TOOL = { x: 90, y: 488, meaning: 487, corner: 24, space: 30, name: `700 40px ${MONO}` }
const TOOL_MEANING = `500 38px ${SANS}`

/** A tool's pill at its place on the plate. */
interface PlacedPill {
  name: string
  row: number
  x: number
  width: number
}

/** Lays the pills out, with the fonts as they are now. */
function placedPills({ context }: Pen, names: readonly string[]): PlacedPill[] {
  let row = 0
  let x = MARGIN.left
  return names.map((name) => {
    const width = pillWidth(context, name, PILLS.font)
    if (x + width > MARGIN.right) {
      row += 1
      x = MARGIN.left
    }
    const placed = { name, row, x, width }
    x += width + PILLS.space
    return placed
  })
}

const pillTop = (row: number) => PILLS.y + row * PILLS.row

function drawToolPill(pen: Pen, { name, row, x }: PlacedPill, colour: 'blue' | 'orange'): void {
  const { font, height } = PILLS
  drawPill(pen, name, { x, y: pillTop(row) }, { font, height, colour })
}

/** How far across the arrow goes down: between two pills of the next row, as near `asked` as it can. */
function arrowPlace(pills: readonly PlacedPill[], asked: PlacedPill): number {
  const middle = asked.x + asked.width / 2
  const spaces = pills
    .filter(({ row }) => row === asked.row + 1)
    .map(({ x, width }) => x + width + PILLS.space / 2)
  const [nearest = middle] = spaces.toSorted(
    (one, other) => Math.abs(one - middle) - Math.abs(other - middle),
  )
  return nearest
}

/** A little long, as it is one part of the plate after the other. */
export function whichPlate(
  { setup, toolCalls }: Pick<ExampleTurn, 'setup' | 'toolCalls'>,
  words: Words['which'],
): PlateScript {
  const { name: asked } = nth(toolCalls, 0)
  const names = setup.tools.map(({ name }) => name)
  /** Every pill, and the one asked for. */
  const laidOut = (pen: Pen) => {
    const pills = placedPills(pen, names)
    return { pills, lit: nth(pills, names.indexOf(asked)) }
  }
  const boxAt = DOWN.at + DOWN.grows
  return {
    title: words.title,
    note: words.note,
    parts: [
      {
        at: 0,
        draw: (pen) => {
          const { context } = pen
          const alpha = context.globalAlpha
          context.globalAlpha = alpha * PILLS.faint
          for (const pill of laidOut(pen).pills) drawToolPill(pen, pill, 'blue')
          context.globalAlpha = alpha
        },
      },
      {
        at: PART_GAP,
        draw: (pen) => {
          drawToolPill(pen, laidOut(pen).lit, 'orange')
        },
      },
      {
        at: DOWN.at,
        draw: (pen, seconds) => {
          const { pills, lit } = laidOut(pen)
          const x = arrowPlace(pills, lit)
          const from = pillTop(lit.row) + PILLS.height + DOWN.below
          const grown = Math.min((seconds - DOWN.at) / DOWN.grows, 1)
          drawArrow(pen, { x, y: from }, { x, y: from + (DOWN.to - from) * grown })
        },
      },
      {
        at: boxAt,
        draw: (pen) => {
          drawBox(pen, TOOL_BOX, { corner: TOOL.corner, isFilled: true, colour: 'orange' })
          const { chip, plate } = pen.look
          const { x, y } = TOOL
          drawText(pen, asked, { x, y }, { font: TOOL.name, colour: chip.orange.text })
          // The pen still has the name's font.
          const after = x + pen.context.measureText(asked).width + TOOL.space
          const meaning = { font: TOOL_MEANING, colour: plate.muted }
          drawText(pen, words.describe(asked), { x: after, y: TOOL.meaning }, meaning)
        },
      },
      {
        at: boxAt + PART_GAP,
        draw: (pen) => {
          drawFoot(pen, words.foot, FOOT)
        },
      },
    ],
  }
}

/** The sources, one under the other: the board with its name, the rules and the engine. */
const SOURCE_BOARD = { x: MARGIN.left, y: 176, size: 250 }
const SOURCE = { font: `600 32px ${SANS}`, height: 54, boardName: 462, rules: 482, engine: 552 }
/** The line through the engine: how far inside its pill, and the words beside it. */
const NEVER = { inset: 8, width: 5, space: 16, drop: 38, faint: 0.6 }
const ACROSS = { from: { x: 350, y: 310 }, to: { x: 430, y: 310 } }
const ANSWER = { x: 470, title: 206, y: 258, line: 48, font: `600 33px ${MONO}` }

export function factsPlate(
  { position, toolCalls }: Pick<ExampleTurn, 'position' | 'toolCalls'>,
  words: Words['facts'],
): PlateScript {
  const { result } = nth(toolCalls, 0)
  const draws: ((pen: Pen) => void)[] = [
    (pen) => {
      drawBoard(pen, piecesOf(position.fen), SOURCE_BOARD)
      const middle = SOURCE_BOARD.x + SOURCE_BOARD.size / 2
      const style = { font: SOURCE.font, colour: pen.look.plate.text, align: 'center' } as const
      drawText(pen, words.board, { x: middle, y: SOURCE.boardName }, style)
    },
    (pen) => {
      drawPill(pen, words.rules, { x: MARGIN.left, y: SOURCE.rules }, SOURCE)
    },
    (pen) => {
      drawNeverAsked(pen, words)
    },
    (pen) => {
      drawArrow(pen, ACROSS.from, ACROSS.to)
    },
    (pen) => {
      const { text, muted } = pen.look.plate
      const { font, line, title, x, y } = ANSWER
      drawText(pen, words.answer, { x, y: title }, { font: SOURCE.font, colour: muted })
      wrapLines(pen, result, { font, width: MARGIN.right - x }).forEach((moves, index) => {
        drawText(pen, moves, { x, y: y + index * line }, { font, colour: text })
      })
    },
  ]
  return {
    title: words.title,
    note: words.note,
    parts: inOrder(draws),
  }
}

/** The chess engine: a faint dashed pill, crossed out, and that it is never asked. */
function drawNeverAsked(pen: Pen, { engine, never }: Words['facts']): void {
  const { context, look } = pen
  const place = { x: MARGIN.left, y: SOURCE.engine }
  const { font, height } = SOURCE
  const alpha = context.globalAlpha
  context.globalAlpha = alpha * NEVER.faint
  drawPill(pen, engine, place, { font, height, state: 'out' })
  context.globalAlpha = alpha
  const right = place.x + pillWidth(context, engine, font)
  const middle = place.y + height / 2
  context.lineWidth = NEVER.width
  context.strokeStyle = look.plate.no
  context.beginPath()
  context.moveTo(place.x + NEVER.inset, middle)
  context.lineTo(right - NEVER.inset, middle)
  context.stroke()
  const beside = { x: right + NEVER.space, y: place.y + NEVER.drop }
  drawText(pen, never, beside, { font, colour: look.plate.no })
}
