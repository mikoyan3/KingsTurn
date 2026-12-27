// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The plates of the Pawn, the Bishop, the Knight, the Rook and the King (design 11.3 and 12.3, #300 to #305):
// when each comes, and how long its parts take to appear in their order. How they look is judged by eye:
// nothing is drawn.
import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { exampleTokens, exampleTurn } from '../facts'
import type { SceneView } from '../sceneContract.ts'
import type { How } from '../tour.ts'
import { SCENE_WORDS } from '../words.ts'
import indexCss from '@/index.css?raw'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'
import { askingParts } from './bishopPlates.ts'
import { BOARD, LOOKS } from './colours.ts'
import { evaluationPoints, lineUpTo } from './kingPlates.ts'
import { requestLines } from './knightPlates.ts'
import { litRankAt } from './pawnPlates.ts'
import { movementOf } from './movement.ts'
import { Plates } from './plates.ts'
import { piecesAt } from './rookPlates.ts'
import { restingOf } from './views.ts'

function spyOnCanvases() {
  // jsdom draws no canvas: the plates stay blank.
  return vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
}

beforeEach(() => {
  spyOnCanvases()
})

/** The plates, shown one view after the other as the scene does it. */
function platesAt(first: SceneView['step']) {
  const shown = {
    facts: exampleTurn,
    tokens: exampleTokens,
    words: SCENE_WORDS,
    quality: 'full',
  } as const
  const plates = new Plates(new THREE.Scene(), shown, LOOKS.dark)
  let view: SceneView | null = null
  function show(
    step: SceneView['step'],
    how: How,
    clock: number,
    mode: SceneView['mode'] = 'step',
  ): void {
    const next = { step, mode }
    plates.show(restingOf(next), movementOf(view, next, how), clock)
    view = next
  }
  show(first, 'jump', 0)
  return { plates, show }
}

describe('a plate’s canvas', () => {
  it('is kept in main memory, so that no frame is late while its parts appear (#309)', () => {
    const { calls } = spyOnCanvases().mock

    platesAt('position-start')

    expect(calls.length).toBeGreaterThan(0)
    for (const call of calls) expect(call).toEqual(['2d', { willReadFrequently: true }])
  })
})

describe('a plate on Next', () => {
  it('fades in from 2.0 to 2.4 as the Pawn opens, and its parts appear from 2.2', () => {
    const { plates, show } = platesAt('position-start')

    show('position-board', 'travel', 0)

    expect(plates.stateAt('board', 2)).toEqual({ presence: 0, seconds: 0 })
    expect(plates.stateAt('board', 2.4).presence).toBeCloseTo(1, 6)
    expect(plates.stateAt('board', 2.2).seconds).toBe(0)
    expect(plates.stateAt('board', 3.2).seconds).toBeCloseTo(1, 6)
    // The board, four rows of moves, the pill and the foot line, 0.35 apart; the last fades in 0.3.
    expect(plates.ends).toBeCloseTo(2.2 + 6 * 0.35 + 0.3, 6)
  })

  it('comes from 1.3 to 1.7 between two stations, after the one before it has gone', () => {
    const { plates, show } = platesAt('position-board')

    show('position-fen', 'travel', 0)

    expect(plates.stateAt('board', 0.4).presence).toBe(0)
    expect(plates.stateAt('fen', 1.3).presence).toBe(0)
    expect(plates.stateAt('fen', 1.7).presence).toBeCloseTo(1, 6)
    expect(plates.stateAt('fen', 1.5).seconds).toBe(0)
    // The board, eight ranks of 0.25, the five fields and the whole line.
    expect(plates.ends).toBeCloseTo(1.5 + 0.35 + 8 * 0.25 + 0.35 + 0.3, 6)
  })

  it('fills four blanks before its foot line at step 1.3', () => {
    const { plates, show } = platesAt('position-fen')

    show('position-message', 'travel', 0)

    expect(plates.ends).toBeCloseTo(1.5 + 5 * 0.35 + 0.3, 6)
  })

  it('goes from 0 to 0.5 on the way to the next piece', () => {
    const { plates, show } = platesAt('position-message')

    show('setup-arrive', 'travel', 0)

    expect(plates.stateAt('message', 0.25).presence).toBeCloseTo(0.5, 6)
    expect(plates.stateAt('message', 0.5).presence).toBe(0)
  })
})

describe('the Bishop’s plates on Next', () => {
  // When the last part is there, by hand from design 11.3 and 12.3: the parts begin at 2.2 while the
  // Bishop opens and at 1.5 between two stations, and the last one fades in over 0.3.
  it.each([
    {
      from: 'setup-arrive',
      to: 'setup-instructions',
      what: 'the text and the foot line',
      at: 2.85,
    },
    { from: 'setup-instructions', to: 'setup-asking', what: 'text, box and text', at: 2.5 },
    { from: 'setup-asking', to: 'setup-tools', what: 'seven rows, 0.15 apart', at: 2.7 },
    {
      from: 'setup-tools',
      to: 'setup-prompt',
      what: 'the left box, its three parts, the right box, the sum and the foot line',
      at: 3.9,
    },
  ] as const)('at $to show $what, one after another', ({ from, to, at }) => {
    const { plates, show } = platesAt(from)

    show(to, 'travel', 0)

    expect(plates.ends).toBeCloseTo(at, 6)
  })
})

describe('the Knight’s plates on Next', () => {
  // By hand as the Bishop's: the parts begin at 2.2 while the Knight opens and at 1.5 between two stations.
  it.each([
    {
      from: 'tools-arrive',
      to: 'tools-readable',
      what: 'the request, three checks and the foot line',
      at: 3.9,
    },
    {
      from: 'tools-readable',
      to: 'tools-which',
      // Faint pills, the lit one at 0.35, the arrow from 0.7 for 0.4, the box, the foot line 0.35 later.
      what: 'the pills, the lit one, a growing arrow, the box and the foot line',
      at: 3.25,
    },
    {
      from: 'tools-which',
      to: 'tools-facts',
      what: 'the board, the rules, the engine, the arrow and the answer',
      at: 3.2,
    },
  ] as const)('at $to show $what, one after another', ({ from, to, at }) => {
    const { plates, show } = platesAt(from)

    show(to, 'travel', 0)

    expect(plates.ends).toBeCloseTo(at, 6)
  })

  it('are all three there when the reader looks inside him', () => {
    const { plates, show } = platesAt('tools-arrive')

    show('tools-arrive', 'settle', 0, 'inside')

    for (const id of ['readable', 'which', 'facts'] as const)
      expect(plates.stateAt(id, 2).presence).toBeCloseTo(1, 6)
  })
})

describe('the Rook’s plates on Next', () => {
  // By hand as the Bishop's: the parts begin at 2.2 while the Rook opens and at 1.5 between two stations.
  it.each([
    {
      from: 'rules-arrive',
      to: 'rules-legal',
      what: 'the move, three checks and the answer',
      at: 3.9,
    },
    {
      from: 'rules-legal',
      to: 'rules-refused',
      what: 'the try, the refusal, the circles, the first one filled and the foot line',
      at: 3.2,
    },
    {
      from: 'rules-refused',
      to: 'rules-moves',
      // The knight slides from 0.4 to 1.3; the outlines come then, the new move and the state after them.
      what: 'the board, the sliding knight, the outlines, the new move and the state',
      at: 3.8,
    },
    {
      from: 'rules-moves',
      to: 'rules-recorded',
      what: 'five rows and the foot line',
      at: 3.55,
    },
  ] as const)('at $to show $what, one after another', ({ from, to, at }) => {
    const { plates, show } = platesAt(from)

    show(to, 'travel', 0)

    expect(plates.ends).toBeCloseTo(at, 6)
  })

  it('are all four there when the reader looks inside him', () => {
    const { plates, show } = platesAt('rules-arrive')

    show('rules-arrive', 'settle', 0, 'inside')

    for (const id of ['legal', 'refused', 'moves', 'recorded'] as const)
      expect(plates.stateAt(id, 2).presence).toBeCloseTo(1, 6)
  })
})

describe('the board of step 5.3', () => {
  /** The letters on the squares that change, at `seconds` of the plate's clock. */
  const at = (seconds: number) => {
    const pieces = piecesAt(exampleTurn, seconds)
    const on = (x: number, y: number) =>
      pieces.filter((piece) => piece.x === x && piece.y === y).map(({ letter }) => letter)
    // f3 is the sixth file and the sixth row from the top, e5 the fifth file and the fourth row.
    return { f3: on(5, 5), e5: on(4, 3), count: pieces.length }
  }

  it('is as it was before the move until 0.4', () => {
    for (const seconds of [0, 0.4]) expect(at(seconds)).toEqual({ f3: ['N'], e5: ['p'], count: 32 })
  })

  it('has the knight half-way, over the other pieces, and the pawn still there at 0.85', () => {
    const { x, y, letter } = piecesAt(exampleTurn, 0.85).at(-1) ?? {}

    expect(letter).toBe('N')
    expect(x).toBeCloseTo(4.5, 6)
    expect(y).toBeCloseTo(4, 6)
    expect(at(0.85)).toEqual({ f3: [], e5: ['p'], count: 32 })
  })

  it('has the knight on e5 and no pawn from 1.3 on', () => {
    for (const seconds of [1.31, 5]) expect(at(seconds)).toEqual({ f3: [], e5: ['N'], count: 31 })
  })
})

describe('the King’s plates on Next', () => {
  // By hand as the Bishop's: the parts begin at 2.2 while the King opens and at 1.5 between two stations.
  it.each([
    {
      from: 'referee-asleep',
      to: 'referee-positions',
      // The line begins 0.35 after the axis and takes 2.4.
      what: 'the axis with the names, and the line from left to right',
      at: 4.95,
    },
    {
      from: 'referee-positions',
      to: 'referee-costs',
      what: 'thirteen moves, 0.12 apart',
      at: 3.24,
    },
    {
      from: 'referee-costs',
      to: 'referee-accuracy',
      // The bars grow from 0.35 for 1.2, and the foot line comes then.
      what: 'the numbers, their growing bars and the foot line',
      at: 3.35,
    },
  ] as const)('at $to show $what, one after another', ({ from, to, at }) => {
    const { plates, show } = platesAt(from)

    show(to, 'travel', 0)

    expect(plates.ends).toBeCloseTo(at, 6)
  })

  it('are all three there when the reader looks inside him', () => {
    const { plates, show } = platesAt('referee-asleep')

    show('referee-asleep', 'settle', 0, 'inside')

    for (const id of ['positions', 'costs', 'accuracy'] as const)
      expect(plates.stateAt(id, 2).presence).toBeCloseTo(1, 6)
  })
})

describe('the line of step 6.1', () => {
  const points = evaluationPoints(exampleTurn)

  it('has a point before each of the 13 moves and one at the end, across the whole axis', () => {
    expect(points).toHaveLength(14)
    expect(points[0]?.x).toBe(270)
    expect(points.at(-1)?.x).toBe(1330)
  })

  // 100 px for a pawn above 0 at 470, and a mate for White at the top line, 206 (the reference drawing).
  it.each([
    ['1. e4, +0.36', 0, 434],
    ['1... e5, +0.28, although the facts have it from Black’s side', 1, 442],
    ['5... Bxd1, +1.73', 9, 297],
    ['6. Bxf7+, White mates in 2', 10, 206],
    ['6... Ke7, White mates in 1', 11, 206],
    ['the end of the game, checkmate', 13, 206],
  ])('stands before %s at its height', (_, index, y) => {
    expect(points[index]?.y).toBeCloseTo(y, 6)
  })

  it('is drawn from left to right: half-way across it ends between two points', () => {
    const half = lineUpTo(points, 0.5)

    // Between 4. Nc3 (+0.82) and 4... g6 (+0.42).
    expect(half).toHaveLength(8)
    expect(half.at(-1)?.x).toBeCloseTo(800, 6)
    expect(half.at(-1)?.y).toBeCloseTo(408, 6)
  })

  it('is whole at the end', () => {
    expect(lineUpTo(points, 1)).toEqual(points)
  })
})

describe('the request on its plate', () => {
  it('is what the model wrote between the tags, with the closing one the provider leaves out', () => {
    expect(requestLines(exampleTurn)).toEqual([
      '<tool_call>',
      '{"name": "get_legal_moves", "arguments": {}}',
      '</tool_call>',
    ])
  })
})

describe('the text about asking for a tool', () => {
  it('stands on its plate word for word, its example in the box', () => {
    const { before, example, after } = askingParts(exampleTurn.setup)

    expect(example.split('\n')).toHaveLength(3)
    expect(example).toMatch(/^<tool_call>\n\{.*\}\n<\/tool_call>$/)
    expect([before, example, after].join('\n')).toBe(exampleTurn.setup.asking)
  })
})

describe('a plate is complete', () => {
  it('at once from an address, and the others are not there', () => {
    const { plates } = platesAt('position-fen')

    const complete = plates.stateAt('fen', 0)
    expect(complete.presence).toBe(1)
    expect(complete.seconds).toBeCloseTo(3, 6)
    expect(plates.stateAt('board', 0).presence).toBe(0)
    expect(plates.stateAt('message', 0).presence).toBe(0)
    expect(plates.ends).toBeLessThanOrEqual(0)
  })

  it('as it comes back on Previous', () => {
    const { plates, show } = platesAt('position-message')

    show('position-fen', 'settle', 0)

    expect(plates.stateAt('fen', 1.4).presence).toBeCloseTo(1, 6)
    expect(plates.stateAt('fen', 1).seconds).toBeCloseTo(3, 6)
  })

  it('with the two others when the reader looks inside', () => {
    const { plates, show } = platesAt('position-start')

    show('position-start', 'settle', 0, 'inside')

    for (const id of ['board', 'fen', 'message'] as const)
      expect(plates.stateAt(id, 2).presence).toBeCloseTo(1, 6)
  })

  it('with the Bishop’s three others when the reader looks inside him, and the Pawn’s stay away', () => {
    const { plates, show } = platesAt('setup-arrive')

    show('setup-arrive', 'settle', 0, 'inside')

    for (const id of ['instructions', 'asking', 'toolsOffered', 'prompt'] as const)
      expect(plates.stateAt(id, 2).presence).toBeCloseTo(1, 6)
    expect(plates.stateAt('message', 2).presence).toBe(0)
  })

  it('at once when motion is reduced on the way', () => {
    const { plates, show } = platesAt('position-start')
    show('position-board', 'travel', 0)

    plates.finish()

    expect(plates.stateAt('board', 0.1).presence).toBe(1)
    expect(plates.stateAt('board', 0.1).seconds).toBeCloseTo(2.4, 6)
  })
})

describe('the blue frame of the FEN plate', () => {
  it.each([
    [0, null],
    [0.35, 8],
    [0.61, 7],
    [2.11, 1],
    // It ends on rank 6, whose text shows both kinds of sign (design 12.3).
    [2.36, 6],
    [3, 6],
  ])('after %d s is on rank %s', (seconds, rank) => {
    expect(litRankAt(seconds)).toBe(rank)
  })
})

describe('a move class on a plate', () => {
  const [lightCss = '', darkCss = ''] = indexCss.split('\n.dark {')

  it.each(['great', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'] as const)(
    'has the app’s own colours in both themes: %s',
    (moveClass) => {
      const { colour, onColour } = MOVE_CLASSES[moveClass]
      for (const [variable, part] of [
        [colour, 'fill'],
        [onColour, 'text'],
      ] as const) {
        const name = variable.slice('var('.length, -')'.length)
        const line = (theme: 'dark' | 'light') =>
          `${name}: ${LOOKS[theme].moveClasses[moveClass][part]};`
        expect(lightCss).toContain(line('light'))
        // The dark theme names only the colours it changes.
        expect(darkCss.includes(`${name}:`) ? darkCss : lightCss).toContain(line('dark'))
      }
    },
  )
})

describe('the board on a plate', () => {
  it('has the colours of the app’s own board', () => {
    expect(indexCss).toContain(`--board-square-light: ${BOARD.light};`)
    expect(indexCss).toContain(`--board-square-dark: ${BOARD.dark};`)
    expect(indexCss).toContain(`--board-piece-white: ${BOARD.white};`)
    expect(indexCss).toContain(`--board-piece-black: ${BOARD.black};`)
  })
})
