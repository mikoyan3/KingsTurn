// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The view of all six pieces as the page sees it (design 3.1, 3.5, 4.1, 4.2, 4.5, 5, 18 and 19.1, #306): its
// address, what is on the screen in it, the labels that enter a piece, and the ways back. Only the
// scene's factory is replaced, by a fake that records what the page asks of it.
import { act, screen, waitFor, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { nth } from '@/shared/lib/nth.ts'
import { setWindowSize } from '@/test/matchMedia.ts'
import { fakeFactory, LARGE, lastShown, openWithScene } from './fakeScene.ts'
import { renderAt, shownStep } from './testHelpers.tsx'

vi.mock('./loadScene.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./loadScene.ts')>()
  return { loadScene: vi.fn(actual.loadScene) }
})

beforeAll(() => import('.'))

/** The labels of design 4.5, from the Pawn to the King. */
const LABELS = [
  'Pawn The position Runs in the game runner, with python-chess',
  'Bishop The AI setup Runs in the agent loop, inside the game runner',
  'Queen The model Runs in Microsoft Foundry, deployment gpt-4.1-mini',
  'Knight The tools Runs in KingsTurn’s MCP server, inside the game runner',
  'Rook The rules and the record Runs in the game runner, stored in PostgreSQL',
  'King The referee Runs in Stockfish 15.1, started after the game',
]

const allSix = () => screen.getByRole('button', { name: 'All six pieces' })
const backToTheTour = () => screen.getByRole('button', { name: 'Back to the tour' })
/** The step panel, or `null` in the view of all six. */
const panelOrNone = () => screen.queryByRole('region', { name: /^\d\.\d / })

describe('"All six pieces"', () => {
  it('takes the panel and an open card away', async () => {
    const { user } = await openWithScene('/how-it-works/model-weights')
    await user.click(screen.getByRole('button', { name: 'About this part' }))

    await user.click(allSix())

    expect(panelOrNone()).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('asks the scene for that view and takes its address', async () => {
    const { user, scene } = await openWithScene('/how-it-works/model-weights')

    await user.click(allSix())

    expect(lastShown(scene)).toEqual(['model-weights', 'all', 'settle'])
    expect(window.location.pathname).toBe('/how-it-works/all')
  })

  it('keeps the focus and says the view in the live region', async () => {
    const { user } = await openWithScene('/how-it-works/model-weights')

    await user.click(allSix())

    expect(allSix()).toHaveFocus()
    const live = within(screen.getByRole('main')).getByRole('status')
    expect(live).toHaveTextContent('All six pieces')
  })

  it('opens from "Look inside" too, and comes back to the step', async () => {
    const { user, scene } = await openWithScene('/how-it-works/model-weights')
    await user.click(screen.getByRole('button', { name: 'Look inside' }))

    await user.click(allSix())
    expect(lastShown(scene)).toEqual(['model-weights', 'all', 'settle'])

    await user.click(backToTheTour())
    expect(lastShown(scene)).toEqual(['model-weights', 'step', 'settle'])
  })

  it('disables Previous, the map, "Look inside" and itself (design 4.2)', async () => {
    const { user, scene } = await openWithScene('/how-it-works/model-weights')
    await user.click(allSix())
    const map = within(screen.getByRole('list', { name: 'The six pieces' }))
    const disabled = [
      screen.getByRole('button', { name: 'Previous' }),
      ...map.getAllByRole('button'),
      screen.getByRole('button', { name: 'Look inside' }),
      allSix(),
    ]
    const asked = scene.show.mock.calls.length

    for (const button of disabled) {
      expect(button).toHaveAttribute('aria-disabled', 'true')
      await user.click(button)
    }
    await user.keyboard('{ArrowLeft}')

    expect(disabled).toHaveLength(9)
    expect(scene.show).toHaveBeenCalledTimes(asked)
    expect(window.location.pathname).toBe('/how-it-works/all')
  })

  it('shows at once with reduced motion', async () => {
    const { user, scene } = await openWithScene('/how-it-works/model-weights', { reduced: true })

    await user.click(allSix())

    expect(lastShown(scene)).toEqual(['model-weights', 'all', 'jump'])
  })
})

describe('the address of all six', () => {
  it('opens the view at once, and the tour then begins at its first step', async () => {
    const { user, scene } = await openWithScene('/how-it-works/all')
    expect(lastShown(scene)).toEqual(['position-start', 'all', 'jump'])
    expect(panelOrNone()).toBeNull()

    await user.click(backToTheTour())

    expect(shownStep()).toBe('1.0 A turn begins')
    expect(window.location.pathname).toBe('/how-it-works')
  })
})

describe('the way back to the tour', () => {
  it.each([
    ['its button', null],
    ['→', '{ArrowRight}'],
    ['Esc', '{Escape}'],
  ])('with %s leads to the step the reader left', async (_, key) => {
    const { user, scene } = await openWithScene('/how-it-works/tools-which')
    await user.click(allSix())

    await (key === null ? user.click(backToTheTour()) : user.keyboard(key))

    expect(lastShown(scene)).toEqual(['tools-which', 'step', 'settle'])
    expect(shownStep()).toBe('4.2 Which tool?')
    expect(window.location.pathname).toBe('/how-it-works/tools-which')
  })

  it('is step 1.0 with Reset', async () => {
    const { user, scene } = await openWithScene('/how-it-works/tools-which')
    await user.click(allSix())

    await user.click(screen.getByRole('button', { name: 'Reset' }))

    expect(lastShown(scene)).toEqual(['position-start', 'step', 'jump'])
    expect(shownStep()).toBe('1.0 A turn begins')
    expect(window.location.pathname).toBe('/how-it-works')
  })
})

describe('the six labels', () => {
  it('are buttons that Tab reaches from the Pawn to the King, before the transport', async () => {
    const { user, options } = await openWithScene('/how-it-works/all')
    const labels = LABELS.map((name) => screen.getByRole('button', { name }))
    for (const label of labels) expect(options.labels).toContainElement(label)

    nth(labels, 0).focus()
    for (const label of labels) {
      expect(label).toHaveFocus()
      await user.tab()
    }
    expect(screen.getByRole('button', { name: 'Previous' })).toHaveFocus()
  })

  it.each([
    [0, 'position-start', '1.0 A turn begins'],
    [1, 'setup-arrive', '2.0 The message reaches the AI setup'],
    [2, 'model-arrive', '3.0 The prompt arrives'],
    [3, 'tools-arrive', '4.0 The answer reaches the tools'],
    [4, 'rules-arrive', '5.0 Still only text'],
    [5, 'referee-asleep', '6.0 Asleep until the game is over'],
  ])('number %i opens its piece’s first step, %s', async (index, step, title) => {
    const { user, scene } = await openWithScene('/how-it-works/model-weights')
    await user.click(allSix())
    const label = screen.getByRole('button', { name: nth(LABELS, index) })

    await user.click(label)

    expect(lastShown(scene)).toEqual([step, 'step', 'settle'])
    expect(shownStep()).toBe(title)
    // The label goes with the view; the focus must not go with it.
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus()
  })
})

describe('a click in the picture of all six', () => {
  it('on a piece opens its first step, also from another step of the same piece', async () => {
    const { user, scene, options } = await openWithScene('/how-it-works/model-weights')
    await user.click(allSix())

    act(() => {
      options.on.enter('model')
    })

    expect(lastShown(scene)).toEqual(['model-arrive', 'step', 'settle'])
    expect(shownStep()).toMatch(/^3\.0 /)
  })

  it('on the piece of the step the reader left enters it', async () => {
    const { user, scene, options } = await openWithScene('/how-it-works/model-arrive')
    await user.click(allSix())

    act(() => {
      options.on.enter('model')
    })

    expect(lastShown(scene)).toEqual(['model-arrive', 'step', 'settle'])
  })

  it('on a channel opens its card, which Esc closes before the view', async () => {
    const { user, options } = await openWithScene('/how-it-works/all')
    act(() => {
      options.on.pick('channel')
    })
    expect(screen.getByRole('dialog', { name: 'A channel' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    // "About this part" is not there to take the focus back.
    expect(backToTheTour()).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(shownStep()).toBe('1.0 A turn begins')
  })
})

describe('a card open over all six', () => {
  it('closes as → leads back to the tour', async () => {
    const { user, options } = await openWithScene('/how-it-works/all')
    act(() => {
      options.on.pick('channel')
    })

    await user.keyboard('{ArrowRight}')

    expect(shownStep()).toBe('1.0 A turn begins')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('closes as the piece of the step the reader left is entered', async () => {
    const { options } = await openWithScene('/how-it-works/all')
    act(() => {
      options.on.pick('channel')
    })

    act(() => {
      options.on.enter('position')
    })

    expect(shownStep()).toBe('1.0 A turn begins')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('all six in the text-only layout', () => {
  it('has no button, and the address becomes the page’s own', async () => {
    setWindowSize(1023, 900)
    renderAt('/how-it-works/all')

    expect(await screen.findByRole('button', { name: 'Reset' })).toBeInTheDocument()
    expect(shownStep()).toBe('1.0 A turn begins')
    expect(screen.queryByRole('button', { name: 'All six pieces' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument()
    await waitFor(() => {
      expect(window.location.pathname).toBe('/how-it-works')
    })
  })

  it('becomes the step the reader left when the window shrinks, also once it grows again', async () => {
    const { user } = await openWithScene('/how-it-works/tools-which')
    await user.click(allSix())

    act(() => {
      setWindowSize(1000, 768)
    })
    expect(shownStep()).toBe('4.2 Which tool?')
    expect(window.location.pathname).toBe('/how-it-works/tools-which')

    const again = fakeFactory()
    act(() => {
      setWindowSize(LARGE.width, LARGE.height)
    })
    await waitFor(() => {
      expect(again.create).toHaveBeenCalledTimes(1)
    })
    expect(lastShown(again.latest().scene)).toEqual(['tools-which', 'step', 'jump'])
  })
})
