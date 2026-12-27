// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The "How it works" page with its picture (design 3.3 to 3.5, 4.4, 11.4, 14.3, 17.2 and 19.1,
// #296), rendered through the whole App at an address. Only the scene's factory is replaced, by a
// fake that records what the page asks of it. jsdom has no WebGL 2, so without the fake the real
// factory refuses and the page tells the story in words. It stays one file because every test here
// shares that one replaced module and its fake.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { setPrefersReducedMotion, setWindowSize } from '@/test/matchMedia.ts'
import { fakeFactory, LARGE, type FakeScene, scenesAtWork } from './fakeScene.ts'
import { loadScene } from './loadScene.ts'
import { panel, renderAt } from './testHelpers.tsx'
import { SceneUnsupportedError, type CreateScene } from './sceneContract.ts'
import { UI } from './words.ts'

vi.mock('./loadScene.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./loadScene.ts')>()
  return { loadScene: vi.fn(actual.loadScene) }
})

beforeAll(() => import('.'))

/** What the latest scene was asked to show, in order: `[step id, how]`. */
function shown(scene: FakeScene) {
  return scene.show.mock.calls.map(([view, how]) => [view.step, how])
}

/** The page's root, which carries the picture's state for the browser tests (design 19.2). */
function page() {
  const root = document.querySelector('[data-how-it-works]')
  if (!(root instanceof HTMLElement)) throw new Error('No How it works page')
  return root
}

describe('the picture', () => {
  it('fills the window behind the panel, hidden from assistive technology', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    renderAt('/how-it-works')

    await scenesAtWork(fake, 1)
    const { canvas, theme, reducedMotion } = fake.latest().options
    expect(canvas.isConnected).toBe(true)
    expect(canvas.closest('[aria-hidden="true"]')).not.toBeNull()
    // The app opens dark (product design §11).
    expect(theme).toBe('dark')
    expect(reducedMotion).toBe(true)
    expect(page()).toHaveAttribute('data-full-window')
    for (const line of Object.values(UI.textOnly)) expect(screen.queryByText(line)).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'How it works' })).toBeInTheDocument()
  })

  it('is loaded only once the words are on screen', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    let resolve: (create: CreateScene) => void = () => {}
    vi.mocked(loadScene).mockReturnValue(
      new Promise((done) => {
        resolve = done
      }),
    )
    renderAt('/how-it-works')

    expect(await screen.findByRole('heading', { level: 2, name: /^1\.0 / })).toBeInTheDocument()
    expect(page()).toHaveAttribute('data-picture', 'loading')
    const fake = fakeFactory()
    await act(async () => {
      resolve(fake.create)
      await Promise.resolve()
    })
    await scenesAtWork(fake, 1)
  })

  it('is marked moving while the scene moves and still once it rests', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    renderAt('/how-it-works/model-tokens')

    await waitFor(() => {
      expect(page()).toHaveAttribute('data-picture', 'moving')
    })
    act(() => {
      fake.latest().options.on.rest({ step: 'model-tokens', mode: 'step' })
    })
    expect(page()).toHaveAttribute('data-picture', 'still')
  })

  it('is not still on returning to a step it rested at before, until the scene rests again', async () => {
    setPrefersReducedMotion(false)
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works/model-request')

    await scenesAtWork(fake, 1)
    act(() => {
      fake.latest().options.on.rest({ step: 'model-request', mode: 'step' })
    })
    expect(page()).toHaveAttribute('data-picture', 'still')

    await user.click(screen.getByRole('button', { name: /^Next/ }))
    await user.click(screen.getByRole('button', { name: /^Previous/ }))
    expect(page()).toHaveAttribute('data-picture', 'moving')
    act(() => {
      fake.latest().options.on.rest({ step: 'model-request', mode: 'step' })
    })
    expect(page()).toHaveAttribute('data-picture', 'still')
  })

  it('asks for travel on Next, settle on Previous and the map, and jump for an address', async () => {
    setPrefersReducedMotion(false)
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works/model-tokens')

    await scenesAtWork(fake, 1)
    const { scene } = fake.latest()
    expect(shown(scene)).toEqual([['model-tokens', 'jump']])

    await user.click(screen.getByRole('button', { name: /^Next/ }))
    await user.click(screen.getByRole('button', { name: /^Previous/ }))
    await user.click(screen.getByRole('button', { name: /^Pawn: the position/ }))
    expect(shown(scene)).toEqual([
      ['model-tokens', 'jump'],
      ['model-weights', 'travel'],
      ['model-tokens', 'settle'],
      ['position-start', 'settle'],
    ])
    expect(scene.show.mock.calls.every(([view]) => view.mode === 'step')).toBe(true)
  })

  it('asks for jump on every step with reduced motion', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works')

    await scenesAtWork(fake, 1)
    await user.click(screen.getByRole('button', { name: /^Next/ }))
    await user.click(screen.getByRole('button', { name: /^Next/ }))
    await user.click(screen.getByRole('button', { name: /^Previous/ }))
    expect(shown(fake.latest().scene)).toEqual([
      ['position-start', 'jump'],
      ['position-board', 'jump'],
      ['position-fen', 'jump'],
      ['position-board', 'jump'],
    ])
  })

  it('gives the scene the free area the panel and an open card leave', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works')

    await scenesAtWork(fake, 1)
    const { options, scene } = fake.latest()
    // Design 10.1 at 1440 × 900: the panel is min(420, 31vw) = 420px wide.
    expect(options.insets).toEqual({ left: 476, right: 28, top: 72, bottom: 118 })

    await user.click(screen.getByRole('button', { name: UI.panel.about }))
    // The card is min(440, 33vw) = 440px wide.
    expect(scene.setInsets).toHaveBeenLastCalledWith({
      left: 476,
      right: 496,
      top: 72,
      bottom: 118,
    })

    await user.click(screen.getByRole('button', { name: UI.card.close }))
    expect(scene.setInsets).toHaveBeenLastCalledWith({
      left: 476,
      right: 28,
      top: 72,
      bottom: 118,
    })
  })

  it('keeps the free area when a card would leave less than 360px (design 7.1)', async () => {
    setWindowSize(1024, 640)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works')

    await scenesAtWork(fake, 1)
    const { options, scene } = fake.latest()
    await user.click(screen.getByRole('button', { name: UI.panel.about }))

    expect(scene.setInsets).toHaveBeenLastCalledWith(options.insets)
  })
})

describe('the labels under the pair', () => {
  it.each(['tools-answer', 'tools-again', 'tools-try', 'tools-decision'])(
    'name the piece and the whole at %s, without where it runs',
    async (step) => {
      setWindowSize(LARGE.width, LARGE.height)
      const fake = fakeFactory()
      renderAt(`/how-it-works/${step}`)

      await scenesAtWork(fake, 1)
      const labels = within(fake.latest().options.labels).getAllByRole('button')
      expect(labels.map((label) => label.textContent)).toEqual([
        'Queen The model',
        'Knight The tools',
      ])
    },
  )

  it.each([
    ['Queen The model', 'The model'],
    ['Knight The tools', 'The tools'],
  ])('open the card of their piece: %s', async (label, card) => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works/tools-answer')
    await scenesAtWork(fake, 1)

    await user.click(screen.getByRole('button', { name: label }))

    expect(screen.getByRole('dialog', { name: card })).toBeInTheDocument()
  })
})

describe('the label beside a closed piece', () => {
  /** The Queen's label: the words of design 4.5, in order. */
  const QUEEN = 'Queen The model Runs in Microsoft Foundry, deployment gpt-4.1-mini'

  it('is a button with the words of design 4.5 that opens the piece’s card', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works/model-arrive')

    await scenesAtWork(fake, 1)
    const label = screen.getByRole('button', { name: QUEEN })
    // The scene places it: it lies in the layer the scene was given (design 17.2).
    expect(fake.latest().options.labels).toContainElement(label)

    await user.click(label)
    const card = screen.getByRole('dialog')
    expect(within(card).getByRole('heading', { name: 'The model' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(label).toHaveFocus()
  })

  it('comes after the panel and before the transport in the tab order (design 18)', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works/model-arrive')

    await scenesAtWork(fake, 1)
    screen.getByRole('button', { name: UI.panel.about }).focus()
    await user.tab()
    expect(screen.getByRole('button', { name: QUEEN })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: /^Previous/ })).toHaveFocus()
  })

  it('comes before the transport, an open card and the settings in the tab order (design 18)', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works/model-arrive')
    await scenesAtWork(fake, 1)
    await user.click(screen.getByRole('button', { name: UI.panel.about }))

    screen.getByRole('button', { name: QUEEN }).focus()
    const reached: (string | null)[] = []
    for (const last = UI.settings.motionOn; !reached.at(-1)?.includes(last);) {
      await user.tab()
      reached.push(
        document.activeElement?.getAttribute('aria-label') ??
          document.activeElement?.textContent ??
          null,
      )
    }

    expect(reached.filter((name) => name !== null && !/steps/.test(name))).toEqual([
      UI.controls.previous,
      UI.controls.next,
      UI.controls.lookInside,
      UI.controls.all,
      UI.controls.reset,
      UI.card.close,
      UI.card.technical,
      UI.settings.full,
      UI.settings.motionOn,
    ])
  })

  it('names the piece of the current step', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    renderAt('/how-it-works/rules-arrive')

    await scenesAtWork(fake, 1)
    expect(
      screen.getByRole('button', {
        name: 'Rook The rules and the record Runs in the game runner, stored in PostgreSQL',
      }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: QUEEN })).toBeNull()
  })

  it('is not there in the text-only layout', async () => {
    setWindowSize(1023, 900)
    renderAt('/how-it-works/model-arrive')

    expect(await screen.findByText(UI.textOnly.small)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: QUEEN })).toBeNull()
  })
})

describe('the reduced-motion pill', () => {
  it('starts from the system’s setting, switches it, and tells the scene', async () => {
    setPrefersReducedMotion(false)
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works/position-start')

    const pill = await screen.findByRole('button', { name: UI.settings.motionOff })
    expect(pill).toHaveAttribute('aria-pressed', 'false')
    await scenesAtWork(fake, 1)
    const { options, scene } = fake.latest()
    expect(options.reducedMotion).toBe(false)

    await user.click(pill)
    expect(pill).toHaveAccessibleName(UI.settings.motionOn)
    expect(pill).toHaveAttribute('aria-pressed', 'true')
    expect(scene.setReducedMotion).toHaveBeenLastCalledWith(true)
    await user.click(screen.getByRole('button', { name: /^Next/ }))
    expect(shown(scene).at(-1)).toEqual(['position-board', 'jump'])

    await user.click(pill)
    expect(pill).toHaveAccessibleName(UI.settings.motionOff)
    expect(scene.setReducedMotion).toHaveBeenLastCalledWith(false)
    await user.click(screen.getByRole('button', { name: /^Next/ }))
    expect(shown(scene).at(-1)).toEqual(['position-fen', 'travel'])
  })

  it('starts on when the system asks for reduced motion', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    fakeFactory()
    renderAt('/how-it-works')

    expect(await screen.findByRole('button', { name: UI.settings.motionOn })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})

// The pill decides for everything on the page once the reader has touched it (design 4.4, 11.4).
describe('what moves outside the scene', () => {
  /** A large window with the picture, at `path`; the pill comes with it. */
  async function open(path: string) {
    setWindowSize(LARGE.width, LARGE.height)
    fakeFactory()
    const user = userEvent.setup()
    renderAt(path)
    const pill = await screen.findByRole('button', { name: /^Reduced motion/ })
    return { user, pill }
  }

  /** The number, title and caption of step 3.3, which rise together. */
  function rising() {
    return screen.getByRole('heading', { level: 2, name: /^3\.3 / }).parentElement
  }

  /** The pulsing caret after what the model has written (step 3.3). */
  function pulsing() {
    return panel().querySelector('.animate-pulse')
  }

  /** The lines of moves the point carries. */
  function moveLines() {
    const carried = within(panel()).getByRole('group', { name: 'The point carries' })
    return within(carried)
      .getAllByRole('listitem')
      .map((line) => line.textContent)
  }

  /** Lets `ms` of the build-up of step 6.0 pass. */
  function elapse(ms: number) {
    return act(() => vi.advanceTimersByTimeAsync(ms))
  }

  function fakeTimers() {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
  }

  it('holds still with the pill on, although the system allows motion', async () => {
    setPrefersReducedMotion(false)
    const { user, pill } = await open('/how-it-works/model-writing')
    expect(rising()).toHaveClass('step-in')
    expect(pulsing()).not.toBeNull()

    await user.click(pill)
    expect(rising()).not.toHaveClass('step-in')
    expect(pulsing()).toBeNull()
    await user.click(screen.getByRole('button', { name: UI.panel.about }))
    expect(screen.getByRole('dialog')).not.toHaveClass('card-in')
  })

  it('moves with the pill off, although the system asks for reduced motion', async () => {
    const { user, pill } = await open('/how-it-works/model-writing')
    expect(rising()).not.toHaveClass('step-in')
    expect(pulsing()).toBeNull()

    await user.click(pill)
    expect(rising()).toHaveClass('step-in')
    expect(pulsing()).not.toBeNull()
    await user.click(screen.getByRole('button', { name: UI.panel.about }))
    expect(screen.getByRole('dialog')).toHaveClass('card-in')
  })

  it('builds step 6.0 up with the pill off, although the system asks for reduced motion', async () => {
    const { user, pill } = await open('/how-it-works/rules-recorded')
    await user.click(pill)
    fakeTimers()

    // fireEvent, not userEvent: userEvent waits on timers that only pass when the test says so.
    fireEvent.click(screen.getByRole('button', { name: /^Next/ }))

    expect(moveLines()).toEqual(['5. Nxe5'])
  })

  it('shows all of step 6.0 at once when the pill goes on during the build-up', async () => {
    setPrefersReducedMotion(false)
    const { pill } = await open('/how-it-works/rules-recorded')
    fakeTimers()
    fireEvent.click(screen.getByRole('button', { name: /^Next/ }))
    await elapse(700)
    expect(moveLines()).toEqual(['5. Nxe5 Bxd1'])
    const all = ['5. Nxe5 Bxd1', '6. Bxf7+ Ke7', '7. Nd5#']

    fireEvent.click(pill)
    expect(moveLines()).toEqual(all)
    expect(within(panel()).getByText('1-0, checkmate')).toBeInTheDocument()

    // Switched off again, nothing that was there is taken back.
    fireEvent.click(pill)
    expect(moveLines()).toEqual(all)
  })
})

describe('the theme', () => {
  it('reaches the scene without losing the step or an open card', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works/model-weights')

    await scenesAtWork(fake, 1)
    await user.click(screen.getByRole('button', { name: UI.panel.about }))
    const { scene } = fake.latest()

    // The app's own switch in the top bar (design 4.4).
    const themes = screen.getByRole('group', { name: 'Theme' })
    await user.click(within(themes).getByRole('button', { name: 'Light' }))
    await waitFor(() => {
      expect(scene.setTheme).toHaveBeenLastCalledWith('light')
    })
    await user.click(within(themes).getByRole('button', { name: 'Dark' }))
    await waitFor(() => {
      expect(scene.setTheme).toHaveBeenLastCalledWith('dark')
    })

    expect(screen.getByRole('heading', { level: 2, name: /^3\.2 / })).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(fake.create).toHaveBeenCalledTimes(1)
    expect(shown(scene)).toEqual([['model-weights', 'jump']])
  })
})

describe('the text-only layout', () => {
  /** The line above the panel that says why there is no picture (design 3.5). */
  async function why(line: string) {
    expect(await screen.findByText(line)).toBeInTheDocument()
    expect(page()).not.toHaveAttribute('data-full-window')
    expect(page()).not.toHaveAttribute('data-picture')
    expect(document.querySelector('canvas')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Reduced motion/ })).toBeNull()
  }

  it('comes when the factory fails, and says the picture stopped working', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    setWindowSize(LARGE.width, LARGE.height)
    const cause = new Error('The shader did not compile')
    vi.mocked(loadScene).mockResolvedValue(() => {
      throw cause
    })
    renderAt('/how-it-works')

    await why(UI.textOnly.lost)
    // The reader gets the line; a developer gets the cause.
    expect(logged).toHaveBeenCalledWith(expect.any(String), cause)
  })

  it('comes when the chunk does not load', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    setWindowSize(LARGE.width, LARGE.height)
    const cause = new TypeError('Failed to fetch')
    vi.mocked(loadScene).mockRejectedValue(cause)
    renderAt('/how-it-works')

    await why(UI.textOnly.lost)
    expect(logged).toHaveBeenCalledWith(expect.any(String), cause)
  })

  it('comes when the browser has no WebGL 2', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    vi.mocked(loadScene).mockResolvedValue(() => {
      throw new SceneUnsupportedError()
    })
    renderAt('/how-it-works')

    await why(UI.textOnly.noWebgl)
  })

  it('comes from the real factory in a test environment without WebGL 2', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    renderAt('/how-it-works')

    await why(UI.textOnly.noWebgl)
  })

  it('comes when the scene loses its graphics context', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    renderAt('/how-it-works/model-tokens')

    await scenesAtWork(fake, 1)
    act(() => {
      fake.latest().options.on.lost()
    })
    await why(UI.textOnly.lost)
    expect(fake.latest().scene.dispose).toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 2, name: /^3\.1 / })).toBeInTheDocument()
  })

  it('keeps the app’s header and footer (design 3.3, 19.1)', async () => {
    setWindowSize(800, 600)
    renderAt('/how-it-works')

    await why(UI.textOnly.small)
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
  })

  it('comes in a window smaller than 1024 × 640, without loading the scene', async () => {
    setWindowSize(1023, 900)
    const fake = fakeFactory()
    renderAt('/how-it-works')

    await why(UI.textOnly.small)
    expect(loadScene).not.toHaveBeenCalled()
    expect(fake.create).not.toHaveBeenCalled()
  })

  it('switches both ways as the window grows and shrinks, and keeps the step', async () => {
    setWindowSize(1366, 600)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works/model-weights')
    await why(UI.textOnly.small)

    act(() => {
      setWindowSize(1366, 768)
    })
    await scenesAtWork(fake, 1)
    const first = fake.latest()
    expect(shown(first.scene)).toEqual([['model-weights', 'jump']])
    expect(screen.queryByText(UI.textOnly.small)).toBeNull()

    await user.click(screen.getByRole('button', { name: /^Next/ }))
    act(() => {
      setWindowSize(1000, 768)
    })
    await why(UI.textOnly.small)
    expect(first.scene.dispose).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { level: 2, name: /^3\.3 / })).toBeInTheDocument()

    act(() => {
      setWindowSize(1366, 768)
    })
    await scenesAtWork(fake, 2)
    const second = fake.latest()
    // A canvas whose context was freed cannot draw again: each scene gets its own (#296).
    expect(second.options.canvas).not.toBe(first.options.canvas)
    expect(first.options.canvas.isConnected).toBe(false)
    expect(shown(second.scene)).toEqual([['model-writing', 'jump']])
  })
})

describe('leaving the page', () => {
  it('disposes of the scene', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    const user = userEvent.setup()
    renderAt('/how-it-works')

    await scenesAtWork(fake, 1)
    const { scene, options } = fake.latest()
    await user.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Home' }),
    )

    expect(scene.dispose).toHaveBeenCalledTimes(1)
    expect(options.canvas.isConnected).toBe(false)
  })
})
