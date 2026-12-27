// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The pieces' fades and the opening Queen (design 5, 9 and 11.3): when each moves, and what a running
// movement does when the reader goes on. Nothing is drawn.
import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SceneView } from '../sceneContract.ts'
import { WHOLE_IDS, type How } from '../tour.ts'
import { BuiltPieces } from './builtPieces.ts'
import { LOOKS } from './colours.ts'
import { movementOf } from './movement.ts'
import { restingOf } from './views.ts'

beforeEach(() => {
  // jsdom draws no canvas: the pieces' textures stay blank.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

/** When the game of step 6.0 is over, in seconds from the key press. */
const GAME_OVER = 3.5

/** The pieces, shown one view after the other as the scene does it. */
function pictureAt(first: SceneView['step']) {
  const pieces = new BuiltPieces(new THREE.Scene(), {
    gameOverAt: GAME_OVER,
    quality: 'full',
  })
  let view: SceneView | null = null
  function show(
    step: SceneView['step'],
    how: How,
    clock: number,
    mode: SceneView['mode'] = 'step',
  ): void {
    const next = { step, mode }
    pieces.show(restingOf(next), movementOf(view, next, how), clock)
    view = next
  }
  show(first, 'jump', 0)
  return { pieces, show }
}

/** The Queen on her way in since second 0: she fades in from 1.0 to 1.6. */
function queenComing() {
  const picture = pictureAt('setup-prompt')
  picture.show('model-arrive', 'travel', 0)
  return picture
}

describe('a fade under way', () => {
  it('jumps to its end when Next goes on within the piece', () => {
    const { pieces, show } = queenComing()

    show('model-tokens', 'travel', 0.5)

    expect(pieces.opacityOf('model', 0.5)).toBe(1)
  })

  it('jumps to its end when Next goes on to another piece, and the next one starts', () => {
    const { pieces, show } = pictureAt('model-weights')
    show('model-request', 'settle', 0)

    show('tools-arrive', 'travel', 0.5)

    // The old piece goes 3.4 to 4.0 after the key press (design 11.3).
    expect(pieces.opacityOf('model', 0.5)).toBe(1)
    expect(pieces.opacityOf('model', 3.9)).toBe(1)
    expect(pieces.opacityOf('model', 4.5)).toBe(0)
  })

  it('jumps to its end when a step is shown at once', () => {
    const { pieces, show } = queenComing()

    show('model-arrive', 'jump', 0.5)

    expect(pieces.opacityOf('model', 0.5)).toBe(1)
  })

  it('jumps to its end when motion is reduced', () => {
    const { pieces } = queenComing()

    pieces.finish()

    expect(pieces.opacityOf('model', 0.5)).toBe(1)
    expect(pieces.ends).toBe(-Infinity)
  })
})

describe('the Pawn', () => {
  it('opens on the way to its first plate, and the Queen stays away', () => {
    const { pieces, show } = pictureAt('position-start')

    show('position-board', 'travel', 0)

    expect(pieces.opacityOf('position', 0)).toBe(1)
    expect(pieces.opennessOf('position', 0)).toBe(0)
    expect(pieces.opennessOf('position', 2)).toBe(1)
    expect(pieces.opacityOf('model', 2)).toBe(0)
  })
})

describe('the Knight', () => {
  it('is blue again as the tool’s answer is written, reached between two plates in 0.9', () => {
    const { pieces, show } = pictureAt('tools-which')
    const colourAt = (clock: number) => {
      pieces.draw(clock)
      return pieces.stepColour.getHexString()
    }
    pieces.setLook(LOOKS.dark)
    const [orange, blue] = [LOOKS.dark.carried.orange, LOOKS.dark.carried.blue]
    expect(`#${colourAt(0)}`).toBe(orange)

    show('tools-facts', 'travel', 0)

    expect(`#${colourAt(0.3)}`).toBe(orange)
    expect(`#${colourAt(1.2)}`).toBe(blue)
  })
})

describe('the pair of steps 4.4 to 4.7', () => {
  it.each(['tools-answer', 'tools-again', 'tools-try', 'tools-decision'] as const)(
    'stands closed at %s, both with a label',
    (step) => {
      const { pieces } = pictureAt(step)

      for (const whole of ['model', 'tools'] as const) {
        expect(pieces.opacityOf(whole, 0)).toBe(1)
        expect(pieces.opennessOf(whole, 0)).toBe(0)
        expect(pieces.labelOpacityOf(whole, 0)).toBe(1)
      }
      expect(pieces.opacityOf('setup', 0)).toBe(0)
    },
  )

  it('comes together as the Knight closes by 1.6 and the Queen appears from 0.6 to 1.2', () => {
    const { pieces, show } = pictureAt('tools-facts')

    show('tools-answer', 'travel', 0)

    expect(pieces.opacityOf('model', 0.6)).toBe(0)
    expect(pieces.opacityOf('model', 1.2)).toBeCloseTo(1, 6)
    expect(pieces.opennessOf('tools', 1.6)).toBe(0)
    for (const clock of [0, 2, 5]) expect(pieces.opacityOf('tools', clock)).toBe(1)
    // The labels come once the point has arrived (design 11.3).
    for (const whole of ['model', 'tools'] as const) {
      expect(pieces.labelOpacityOf(whole, 3.4)).toBeCloseTo(0, 6)
      expect(pieces.labelOpacityOf(whole, 4)).toBeCloseTo(1, 6)
    }
  })

  it('lets the reader look inside the Knight, and comes back', () => {
    const { pieces, show } = pictureAt('tools-answer')

    show('tools-answer', 'settle', 0, 'inside')
    expect(pieces.opennessOf('tools', 2)).toBe(1)
    expect(pieces.opacityOf('model', 2)).toBe(0)

    show('tools-answer', 'settle', 5)
    expect(pieces.opennessOf('tools', 6.8)).toBe(0)
    expect(pieces.opacityOf('model', 6.8)).toBeCloseTo(1, 6)
  })

  it('has no label left over from the pair when Previous opens the Knight again', () => {
    const { pieces, show } = pictureAt('tools-answer')

    show('tools-facts', 'settle', 0)

    // The page has taken the labels under the feet away: the one beside him must not flash up.
    for (const clock of [0, 0.3, 0.6, 2]) expect(pieces.labelOpacityOf('tools', clock)).toBe(0)
  })
})

describe('the pieces on the way from the pair to the Rook', () => {
  it('are all three there while the point crosses: he comes 1.0 to 1.6, the pair goes 3.4 to 4.0', () => {
    const { pieces, show } = pictureAt('tools-decision')

    show('rules-arrive', 'travel', 0)

    expect(pieces.opacityOf('rules', 1)).toBe(0)
    for (const whole of ['model', 'tools', 'rules'] as const)
      for (const clock of [1.6, 3.4]) expect(pieces.opacityOf(whole, clock)).toBeCloseTo(1, 6)
    for (const whole of ['model', 'tools'] as const) {
      expect(pieces.opacityOf(whole, 4)).toBe(0)
      for (const clock of [0, 2, 4]) expect(pieces.labelOpacityOf(whole, clock)).toBeCloseTo(0, 6)
    }
    expect(pieces.labelOpacityOf('rules', 3.4)).toBeCloseTo(0, 6)
    expect(pieces.labelOpacityOf('rules', 4)).toBeCloseTo(1, 6)
  })
})

describe('the view of all six pieces', () => {
  it('shows them all closed, each with its label', () => {
    const { pieces, show } = pictureAt('model-weights')

    show('model-weights', 'jump', 0, 'all')

    for (const whole of WHOLE_IDS) {
      expect(pieces.opacityOf(whole, 0)).toBe(1)
      expect(pieces.opennessOf(whole, 0)).toBe(0)
      expect(pieces.labelOpacityOf(whole, 0)).toBe(1)
    }
  })

  it('closes the piece by 1.6 while the others appear in 0.6, and its labels come at the end', () => {
    const { pieces, show } = pictureAt('model-weights')

    show('model-weights', 'settle', 0, 'all')

    expect(pieces.opennessOf('model', 1.5)).toBeGreaterThan(0)
    expect(pieces.opennessOf('model', 1.6)).toBe(0)
    expect(pieces.opacityOf('position', 0.3)).toBeCloseTo(0.5, 6)
    expect(pieces.opacityOf('position', 0.6)).toBeCloseTo(1, 6)
    for (const whole of WHOLE_IDS) {
      expect(pieces.labelOpacityOf(whole, 2.4)).toBeCloseTo(0, 6)
      expect(pieces.labelOpacityOf(whole, 3)).toBeCloseTo(1, 6)
    }
  })

  it('leaves the entered piece alone: the others go in the last 0.6 of the camera’s 2.6', () => {
    const { pieces, show } = pictureAt('model-weights')
    show('model-weights', 'jump', 0, 'all')

    show('rules-arrive', 'settle', 0)

    for (const whole of WHOLE_IDS) expect(pieces.opacityOf(whole, 2)).toBeCloseTo(1, 6)
    for (const whole of WHOLE_IDS)
      expect(pieces.opacityOf(whole, 2.6)).toBeCloseTo(whole === 'rules' ? 1 : 0, 6)
    // The page swaps the labels under the feet for the one beside the piece, which comes at the end.
    for (const whole of WHOLE_IDS) expect(pieces.labelOpacityOf(whole, 0)).toBe(0)
    expect(pieces.labelOpacityOf('rules', 2.6)).toBeCloseTo(1, 6)
  })

  it('swaps the labels under the pair for its own', () => {
    const { pieces, show } = pictureAt('tools-answer')

    show('tools-answer', 'settle', 0, 'all')

    for (const whole of ['model', 'tools'] as const) expect(pieces.labelOpacityOf(whole, 0)).toBe(0)
  })
})

describe('the way from the Rook to the King', () => {
  it('shows the King from 1.0 to 1.6 and is over once he has woken', () => {
    const { pieces, show } = pictureAt('rules-recorded')

    show('referee-asleep', 'travel', 0)

    expect(pieces.opacityOf('referee', 1)).toBe(0)
    expect(pieces.opacityOf('referee', 1.6)).toBeCloseTo(1, 6)
    expect(pieces.opacityOf('rules', 4)).toBe(0)
    // 1.2 to light up his seams, from the end of the game (design 6.7).
    expect(pieces.ends).toBeCloseTo(4.7, 6)
  })

  it('turns the point green in the channel: it is orange up to the top of the Rook', () => {
    const { pieces, show } = pictureAt('rules-recorded')
    pieces.setLook(LOOKS.dark)
    const { orange, green } = LOOKS.dark.carried
    const colourAt = (clock: number) => {
      pieces.draw(clock)
      return `#${pieces.stepColour.getHexString()}`
    }

    show('referee-asleep', 'travel', 0)

    for (const clock of [0, 1.3]) expect(colourAt(clock)).toBe(orange)
    expect([orange, green]).not.toContain(colourAt(1.75))
    expect(colourAt(2.2)).toBe(green)
  })

  it('goes from one mixed colour to the next without a jump when Previous comes on the way', () => {
    const { pieces, show } = pictureAt('rules-recorded')
    pieces.setLook(LOOKS.dark)
    const colourAt = (clock: number) => {
      pieces.draw(clock)
      return pieces.stepColour.clone()
    }
    show('referee-asleep', 'travel', 0)
    const before = colourAt(1.75)

    show('position-start', 'settle', 1.75)

    const after = colourAt(1.75)
    for (const part of ['r', 'g', 'b'] as const) expect(after[part]).toBeCloseTo(before[part], 6)
    expect(`#${colourAt(2.65).getHexString()}`).toBe(LOOKS.dark.carried.blue)
  })
})

describe('two pieces on the way from one to the next', () => {
  it('both show: the next comes from 1.0 to 1.6, and the old one closes by 1.6 and goes 3.4 to 4.0', () => {
    const { pieces } = queenComing()

    expect(pieces.opacityOf('model', 1)).toBe(0)
    expect(pieces.opennessOf('setup', 1.6)).toBe(0)
    for (const whole of ['setup', 'model'] as const)
      for (const clock of [1.6, 3.4]) expect(pieces.opacityOf(whole, clock)).toBeCloseTo(1, 6)
    expect(pieces.opacityOf('setup', 4)).toBe(0)
  })

  it('have no label until the point has arrived (design 9)', () => {
    const { pieces } = queenComing()

    for (const whole of ['setup', 'model'] as const)
      for (const clock of [0, 1.6, 2.5, 3.4])
        expect(pieces.labelOpacityOf(whole, clock)).toBeCloseTo(0, 6)
    expect(pieces.labelOpacityOf('model', 4)).toBeCloseTo(1, 6)
    expect(pieces.labelOpacityOf('setup', 4)).toBe(0)
  })
})

describe('the label of a piece', () => {
  it('is there with it, and goes as it opens', () => {
    const { pieces, show } = pictureAt('setup-arrive')
    expect(pieces.labelOpacityOf('setup', 0)).toBe(1)
    expect(pieces.labelOpacityOf('model', 0)).toBe(0)

    show('setup-instructions', 'travel', 0)

    expect(pieces.labelOpacityOf('setup', 2)).toBe(0)
  })

  it('stays away when Previous comes on the way to the next piece', () => {
    const { pieces, show } = queenComing()

    show('setup-prompt', 'settle', 2)

    for (const clock of [2, 2.3, 2.7, 4])
      expect(pieces.labelOpacityOf('setup', clock)).toBeCloseTo(0, 6)
  })

  it('fades with its piece on the way to another from the map', () => {
    const { pieces, show } = pictureAt('model-arrive')

    show('position-start', 'settle', 0)

    expect(pieces.labelOpacityOf('model', 0.3)).toBeCloseTo(0.5, 6)
    expect(pieces.labelOpacityOf('position', 1.4)).toBeCloseTo(1, 6)
  })
})

describe('the Queen', () => {
  it('opens from 0 to 2.0 on the way to her first station', () => {
    const { pieces, show } = pictureAt('model-arrive')

    show('model-tokens', 'travel', 0)

    expect(pieces.opennessOf('model', 0)).toBe(0)
    expect(pieces.opennessOf('model', 1)).toBeCloseTo(0.5, 6)
    expect(pieces.opennessOf('model', 1.9)).toBeLessThan(1)
    expect(pieces.opennessOf('model', 2)).toBe(1)
  })

  it('is fully open at once when Next comes while she opens', () => {
    const { pieces, show } = pictureAt('model-arrive')
    show('model-tokens', 'travel', 0)

    show('model-weights', 'travel', 1)

    expect(pieces.opennessOf('model', 1)).toBe(1)
  })

  it('closes from where she is when Previous comes while she opens', () => {
    const { pieces, show } = pictureAt('model-arrive')
    show('model-tokens', 'travel', 0)

    show('model-arrive', 'settle', 1)

    expect(pieces.opennessOf('model', 1)).toBeCloseTo(0.5, 6)
    expect(pieces.opennessOf('model', 2.4)).toBe(0)
  })

  it('opens in 2.0 to be looked into, and closes in 1.8', () => {
    const { pieces, show } = pictureAt('model-arrive')

    show('model-arrive', 'settle', 0, 'inside')
    expect(pieces.opennessOf('model', 1.9)).toBeLessThan(1)
    expect(pieces.opennessOf('model', 2)).toBe(1)

    show('model-arrive', 'settle', 10)
    expect(pieces.opennessOf('model', 11.7)).toBeGreaterThan(0)
    expect(pieces.opennessOf('model', 11.8)).toBe(0)
  })

  it('stays open when the reader looks inside from a station and goes back', () => {
    const { pieces, show } = pictureAt('model-weights')

    show('model-weights', 'settle', 0, 'inside')
    show('model-weights', 'settle', 5)

    for (const clock of [0, 1, 5, 6, 10]) expect(pieces.opennessOf('model', clock)).toBe(1)
  })
})
