// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The Bishop's four plates (design 12.3): the instructions, how to ask for a tool, the tools on offer
// and the one prompt they become, each as its parts in the order they appear. Places and sizes are the
// reference drawing's (docs/thesis/prototypes/how-it-works/reference/plates.mjs) except where a constant
// says otherwise, the real texts and the counts come from the facts.
import { SUBMIT_MOVE } from '@/shared/lib/toolNames.ts'
import type { ExampleTokens, ExampleTurn } from '../facts'
import type { SceneWords } from '../sceneContract.ts'
import {
  drawBox,
  drawFoot,
  drawPill,
  drawText,
  FOOT,
  MARGIN,
  MONO,
  wrapLines,
  type Pen,
} from './plateDrawing.ts'
import { PART_GAP, type PlateScript } from './plateScript.ts'
import { SANS } from './textures.ts'

type Setup = ExampleTurn['setup']
type Words = SceneWords['plates']

/** How wide a text or a box is that takes the whole plate. */
const FULL_WIDTH = MARGIN.right - MARGIN.left

/** Large, as it is the whole plate. */
const INSTRUCTIONS = { y: 250, line: 72, font: `600 50px ${MONO}` }

export function instructionsPlate(
  { instructions }: Setup,
  words: Words['instructions'],
): PlateScript {
  return {
    title: words.title,
    note: words.note,
    parts: [
      {
        at: 0,
        draw: (pen) => {
          drawParagraph(pen, instructions, INSTRUCTIONS)
        },
      },
      {
        at: PART_GAP,
        draw: (pen) => {
          drawFoot(pen, words.foot, FOOT)
        },
      },
    ],
  }
}

/** The text about asking: how it stands around its example, and the example's box. Smaller than the
 * reference drawing's, because monospace letters are wider and the plate has to hold it all. */
const ASKING = { y: 208, line: 44, font: `500 28px ${MONO}` }
const EXAMPLE = { font: `600 31px ${MONO}`, inset: 28, line: 40, height: 140, corner: 20 }
/** From the line after the first text: up to the box, down to its first line and to the second text. */
const EXAMPLE_DROP = { box: -22, text: 20, after: 162 }

/** The text KingsTurn adds, cut around its example: the lines from the opening tag to the closing one. */
export function askingParts({ asking, stop }: Setup): {
  before: string
  example: string
  after: string
} {
  const lines = asking.split('\n')
  const from = lines.indexOf(stop.replace('/', ''))
  const to = lines.indexOf(stop) + 1
  return {
    before: lines.slice(0, from).join('\n'),
    example: lines.slice(from, to).join('\n'),
    after: lines.slice(to).join('\n'),
  }
}

export function askingPlate(setup: Setup, words: Words['asking']): PlateScript {
  const { before, example, after } = askingParts(setup)
  /** The line after the first text, as long as it is with the fonts as they are now. */
  const nextLine = (pen: Pen) =>
    ASKING.y + ASKING.line * wrapLines(pen, before, { ...ASKING, width: FULL_WIDTH }).length
  return {
    title: words.title,
    note: words.note,
    parts: [
      {
        at: 0,
        draw: (pen) => {
          drawParagraph(pen, before, ASKING)
        },
      },
      {
        at: PART_GAP,
        draw: (pen) => {
          const y = nextLine(pen)
          const { corner, font, height, inset, line } = EXAMPLE
          const box = { x: MARGIN.left, y: y + EXAMPLE_DROP.box, width: FULL_WIDTH, height }
          drawBox(pen, box, { corner, isFilled: true })
          example.split('\n').forEach((text, index) => {
            const place = { x: MARGIN.left + inset, y: y + EXAMPLE_DROP.text + index * line }
            drawText(pen, text, place, { font, colour: pen.look.chip.blue.text })
          })
        },
      },
      {
        at: 2 * PART_GAP,
        draw: (pen) => {
          drawParagraph(pen, after, { ...ASKING, y: nextLine(pen) + EXAMPLE_DROP.after })
        },
      },
    ],
  }
}

/** One tool per row: a pill with its name, and what it does. */
const TOOL_ROWS = { y: 168, line: 62, pill: 52, meaning: 500, meaningDrop: 37 }
/** The rows come faster than the parts of other plates (design 12.3). */
const ROW_GAP = 0.15

export function toolsOfferedPlate({ tools }: Setup, words: Words['toolsOffered']): PlateScript {
  return {
    title: words.title,
    note: words.note,
    parts: tools.map(({ name }, index) => ({
      at: index * ROW_GAP,
      draw: (pen) => {
        const y = TOOL_ROWS.y + index * TOOL_ROWS.line
        const colour = name === SUBMIT_MOVE ? 'orange' : 'blue'
        const pill = { font: `600 31px ${MONO}`, height: TOOL_ROWS.pill, colour } as const
        drawPill(pen, name, { x: MARGIN.left, y }, pill)
        const meaning = { font: `500 34px ${SANS}`, colour: pen.look.plate.text }
        const place = { x: TOOL_ROWS.meaning, y: y + TOOL_ROWS.meaningDrop }
        drawText(pen, words.describe(name), place, meaning)
      },
    })),
  }
}

/** The two messages, each a box with its parts in rows, and the sum under them. */
const SYSTEM_BOX = { x: MARGIN.left, y: 172, width: 700, height: 290 }
const USER_BOX = { ...SYSTEM_BOX, x: 800, width: 544 }
const BOX = { corner: 26, inset: 28, role: 222 }
const BOX_ROWS = { y: 246, line: 68, pill: 58, countDrop: 40 }
const COUNT_FONT = `600 32px ${SANS}`
const SUM = { x: MARGIN.left, y: 540 }

type Box = typeof SYSTEM_BOX | typeof USER_BOX

export function promptPlate(counts: ExampleTokens['counts'], words: Words['prompt']): PlateScript {
  const { parts } = words
  const systemRows = [
    { name: parts.instructions, count: counts.instructions },
    { name: parts.asking, count: counts.asking },
    { name: parts.tools, count: counts.tools },
  ]
  const draws: ((pen: Pen) => void)[] = [
    (pen) => {
      drawMessageBox(pen, SYSTEM_BOX, words.system, words.tokens(counts.systemMessage))
    },
    ...systemRows.map((row, index) => (pen: Pen) => {
      drawBoxRow(pen, SYSTEM_BOX, index, row)
    }),
    (pen) => {
      drawMessageBox(pen, USER_BOX, words.user, words.tokens(counts.turnMessage))
      drawBoxRow(pen, USER_BOX, 0, { name: words.position, count: counts.turnMessage })
    },
    (pen) => {
      drawText(pen, words.sum, SUM, { font: `700 42px ${SANS}`, colour: pen.look.plate.text })
    },
    (pen) => {
      drawFoot(pen, words.foot, FOOT)
    },
  ]
  return {
    title: words.title,
    note: words.note,
    parts: draws.map((draw, index) => ({ at: index * PART_GAP, draw })),
  }
}

/** The box of a message, with its role and its size. */
function drawMessageBox(pen: Pen, box: Box, role: string, size: string): void {
  drawBox(pen, box, { corner: BOX.corner, isFilled: false })
  const style = { font: `700 36px ${SANS}`, colour: pen.look.plate.text }
  drawText(pen, role, { x: box.x + BOX.inset, y: BOX.role }, style)
  drawCount(pen, box, size, BOX.role)
}

/** One part of a message: its name in a pill, and its tokens. */
function drawBoxRow(
  pen: Pen,
  box: Box,
  index: number,
  { name, count }: { name: string; count: number },
): void {
  const y = BOX_ROWS.y + index * BOX_ROWS.line
  const style = { font: `600 34px ${SANS}`, height: BOX_ROWS.pill }
  drawPill(pen, name, { x: box.x + BOX.inset, y }, style)
  drawCount(pen, box, String(count), y + BOX_ROWS.countDrop)
}

/** A muted number at the right end of a box. */
function drawCount(pen: Pen, box: Box, text: string, y: number): void {
  const style = { font: COUNT_FONT, colour: pen.look.plate.muted, align: 'right' } as const
  drawText(pen, text, { x: box.x + box.width - BOX.inset, y }, style)
}

/** A real text over the whole width of the plate, from the line at `y` down. */
function drawParagraph(
  pen: Pen,
  text: string,
  { y, line, font }: { y: number; line: number; font: string },
): void {
  const style = { font, colour: pen.look.plate.text }
  wrapLines(pen, text, { font, width: FULL_WIDTH }).forEach((words, index) => {
    drawText(pen, words, { x: MARGIN.left, y: y + index * line }, style)
  })
}
