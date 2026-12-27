// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The opened Queen as the page sees her (design 4.2, 4.5, 5, 6.4 and 19.1, #298): "Look inside", her
// three pills, and the answer of step 3.3 written in step with the scene. Only the scene's factory
// is replaced, by a fake that records what the page asks of it.
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { setPrefersReducedMotion, setWindowSize } from '@/test/matchMedia.ts'
import { exampleTokens } from './facts'
import { fakeFactory, LARGE, type FakeScene } from './fakeScene.ts'
import type { SceneOptions } from './sceneContract.ts'
import { panel, renderAt, shownStep } from './testHelpers.tsx'

vi.mock('./loadScene.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./loadScene.ts')>()
  return { loadScene: vi.fn(actual.loadScene) }
})

beforeAll(() => import('.'))

/** The page at `path` in a large window, with a fake scene, and motion unless `reduced`. */
async function openWithScene(
  path: string,
  { reduced = false } = {},
): Promise<{ user: UserEvent; scene: FakeScene; options: SceneOptions }> {
  setPrefersReducedMotion(reduced)
  setWindowSize(LARGE.width, LARGE.height)
  const fake = fakeFactory()
  const user = userEvent.setup()
  renderAt(path)
  await waitFor(() => {
    expect(fake.create).toHaveBeenCalledTimes(1)
  })
  return { user, ...fake.latest() }
}

/** The view the scene was last asked for, and how to get there. */
function lastShown(scene: FakeScene) {
  const last = scene.show.mock.lastCall
  if (last === undefined) throw new Error('The scene was asked for nothing')
  const [view, how] = last
  return [view.step, view.mode, how]
}

const lookInside = () => screen.getByRole('button', { name: 'Look inside' })
const closeThePiece = () => screen.getByRole('button', { name: 'Close the piece' })

describe('"Look inside"', () => {
  it('asks the scene for that view and changes its name while open', async () => {
    const { user, scene } = await openWithScene('/how-it-works/model-weights')

    await user.click(lookInside())

    expect(lastShown(scene)).toEqual(['model-weights', 'inside', 'settle'])
    expect(closeThePiece()).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Look inside' })).toBeNull()
  })

  it('asks for the same step of the round trip and goes back to it', async () => {
    const { user, scene } = await openWithScene('/how-it-works/tools-again')

    await user.click(lookInside())
    expect(lastShown(scene)).toEqual(['tools-again', 'inside', 'settle'])

    await user.click(closeThePiece())
    expect(lastShown(scene)).toEqual(['tools-again', 'step', 'settle'])
  })

  it('goes back to the step with a second press', async () => {
    const { user, scene } = await openWithScene('/how-it-works/model-weights')
    await user.click(lookInside())

    await user.click(closeThePiece())

    expect(lastShown(scene)).toEqual(['model-weights', 'step', 'settle'])
    expect(lookInside()).toBeInTheDocument()
  })

  it('closes an open card first with Esc, and the piece with the next', async () => {
    const { user, scene } = await openWithScene('/how-it-works/model-weights')
    await user.click(lookInside())
    await user.click(screen.getByRole('button', { name: 'About this part' }))

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(closeThePiece()).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(lookInside()).toBeInTheDocument()
    expect(lastShown(scene)).toEqual(['model-weights', 'step', 'settle'])
  })

  it('opens the Pawn from one of its steps', async () => {
    const { user, scene } = await openWithScene('/how-it-works/position-board')

    await user.click(lookInside())

    expect(lastShown(scene)).toEqual(['position-board', 'inside', 'settle'])
  })

  it('ends when the reader goes to another step', async () => {
    const { user, scene } = await openWithScene('/how-it-works/model-tokens')
    await user.click(lookInside())

    await user.click(screen.getByRole('button', { name: /^Next/ }))

    expect(shownStep()).toBe('3.2 Weighed in layers')
    expect(lastShown(scene)).toEqual(['model-weights', 'step', 'travel'])
    expect(lookInside()).toBeInTheDocument()
  })

  it('ends when the map names the step the reader is on', async () => {
    const { user, scene } = await openWithScene('/how-it-works/model-arrive')
    await user.click(lookInside())

    await user.click(screen.getByRole('button', { name: /^Queen: the model, steps/ }))

    expect(lastShown(scene)).toEqual(['model-arrive', 'step', 'settle'])
  })

  it('ends with Reset, also on the first step', async () => {
    const { user, scene } = await openWithScene('/how-it-works')
    await user.click(lookInside())

    await user.click(screen.getByRole('button', { name: 'Reset' }))

    expect(lastShown(scene)).toEqual(['position-start', 'step', 'jump'])
  })

  it('opens at once with reduced motion', async () => {
    const { user, scene } = await openWithScene('/how-it-works/model-weights', { reduced: true })

    await user.click(lookInside())

    expect(lastShown(scene)).toEqual(['model-weights', 'inside', 'jump'])
  })

  it('keeps the picture marked moving until the opened piece rests', async () => {
    const { user, options } = await openWithScene('/how-it-works/model-weights')
    const page = document.querySelector('[data-how-it-works]')
    act(() => {
      options.on.rest({ step: 'model-weights', mode: 'step' })
    })
    expect(page).toHaveAttribute('data-picture', 'still')

    await user.click(lookInside())
    expect(page).toHaveAttribute('data-picture', 'moving')
    act(() => {
      options.on.rest({ step: 'model-weights', mode: 'inside' })
    })
    expect(page).toHaveAttribute('data-picture', 'still')
  })

  it('is not there in the text-only layout', async () => {
    setWindowSize(1023, 900)
    renderAt('/how-it-works/model-weights')

    expect(await screen.findByRole('button', { name: 'Reset' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Look inside' })).toBeNull()
  })
})

describe('the pills beside the Queen’s stations', () => {
  const PILLS = ['3.1 Cut into tokens', '3.2 Weighed in layers', '3.3 Written piece by piece']
  const pills = () => screen.queryAllByRole('button', { name: /^3\.\d / })

  it('name her three stations only while she is open', async () => {
    const { user, options } = await openWithScene('/how-it-works/model-weights')
    expect(pills()).toHaveLength(0)

    await user.click(lookInside())
    expect(pills().map((pill) => pill.textContent)).toEqual(PILLS)
    for (const pill of pills()) expect(options.labels).toContainElement(pill)

    await user.click(closeThePiece())
    expect(pills()).toHaveLength(0)
  })

  it('mark the station of the current step', async () => {
    const { user } = await openWithScene('/how-it-works/model-request')

    await user.click(lookInside())

    const current = pills().filter((pill) => pill.getAttribute('aria-current') === 'step')
    // Step 3.4 stays at the station of 3.3 (design 6.4).
    expect(current.map((pill) => pill.textContent)).toEqual(['3.3 Written piece by piece'])
  })

  it('open their station’s card, and give the focus back', async () => {
    const { user } = await openWithScene('/how-it-works/model-arrive')
    await user.click(lookInside())
    const pill = screen.getByRole('button', { name: '3.1 Cut into tokens' })

    await user.click(pill)
    expect(
      within(screen.getByRole('dialog')).getByRole('heading', { name: 'Cut into tokens' }),
    ).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(pill).toHaveFocus()
    // The pill goes with the opened piece; the focus must not go with it.
    await user.keyboard('{Escape}')
    expect(lookInside()).toHaveFocus()
  })

  it('are not there for a piece without them', async () => {
    const { user } = await openWithScene('/how-it-works/rules-arrive')

    await user.click(lookInside())

    expect(pills()).toHaveLength(0)
  })

  it('are not there for the Pawn, whose plates carry their own titles (design 4.5)', async () => {
    const { user } = await openWithScene('/how-it-works/position-board')

    await user.click(lookInside())

    expect(screen.queryAllByRole('button', { name: /^1\.\d / })).toHaveLength(0)
  })
})

describe('the answer of step 3.3', () => {
  const answer = () => {
    const [first] = exampleTokens.answers
    return first
  }
  /** How many chips of the answer the panel shows. */
  function chips(): number {
    const carried = within(panel()).getByRole('group', { name: 'The point carries' })
    return within(carried).queryAllByRole('listitem').length
  }

  it('shows as many chips as the scene reports written', async () => {
    const { user, options } = await openWithScene('/how-it-works/model-weights')

    await user.click(screen.getByRole('button', { name: /^Next/ }))
    expect(chips()).toBe(0)

    act(() => {
      options.on.written(7)
    })
    expect(chips()).toBe(7)
    act(() => {
      options.on.written(26)
    })
    expect(chips()).toBe(26)
  })

  it('starts empty again when Next comes back to it', async () => {
    const { user, options } = await openWithScene('/how-it-works/model-weights')
    await user.click(screen.getByRole('button', { name: /^Next/ }))
    act(() => {
      options.on.written(26)
    })

    await user.click(screen.getByRole('button', { name: /^Previous/ }))
    await user.click(screen.getByRole('button', { name: /^Next/ }))

    expect(chips()).toBe(0)
  })

  it('is all there at once with reduced motion', async () => {
    const { user } = await openWithScene('/how-it-works/model-weights', { reduced: true })

    await user.click(screen.getByRole('button', { name: /^Next/ }))

    expect(chips()).toBe(answer().length)
  })

  it('is all there at once when the reader comes from step 3.4 or an address', async () => {
    const { user } = await openWithScene('/how-it-works/model-writing')
    expect(chips()).toBe(answer().length)

    await user.click(screen.getByRole('button', { name: /^Next/ }))
    await user.click(screen.getByRole('button', { name: /^Previous/ }))

    expect(chips()).toBe(answer().length)
  })

  it('is all there when the window becomes too small for the picture', async () => {
    const { user } = await openWithScene('/how-it-works/model-weights')
    await user.click(screen.getByRole('button', { name: /^Next/ }))
    expect(chips()).toBe(0)

    act(() => {
      setWindowSize(1000, 768)
    })

    await waitFor(() => {
      expect(chips()).toBe(answer().length)
    })
  })
})
