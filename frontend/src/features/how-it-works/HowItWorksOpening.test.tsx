// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The opening sequence (design 3.1, 11.4, 15, #307), rendered through the whole App at an address: when it
// plays, what the reader sees meanwhile, and how it is skipped. Only the scene's factory is replaced.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { beforeEach, describe, expect, it, onTestFinished, vi, type Mock } from 'vitest'
import type { App } from '@/app/App.tsx'
import { setPrefersReducedMotion, setWindowSize } from '@/test/matchMedia.ts'
import { openAt } from '@/test/openAt.tsx'
import { fakeFactory, LARGE, lastShown, type FakeScene } from './fakeScene.ts'
import type { CreateScene, OpeningPhase } from './sceneContract.ts'
import { shownStep } from './testHelpers.tsx'
import { UI } from './words.ts'

// One mock for every module registry of this file.
const { loadScene } = vi.hoisted(() => ({ loadScene: vi.fn<() => Promise<CreateScene>>() }))
vi.mock('./loadScene.ts', () => ({ loadScene }))

const TITLE = 'Follow one decision'

/** The App as a page load brings it: the opening plays once per load, so each test starts with a fresh one. */
let Loaded: typeof App

beforeEach(async () => {
  vi.resetModules()
  Loaded = (await import('@/app/App.tsx')).App
  await import('.')
  setPrefersReducedMotion(false)
  setWindowSize(LARGE.width, LARGE.height)
})

interface Entered {
  user: UserEvent
  scene: FakeScene
  /** The scene says how far the opening is; `null` once it is over. */
  tell: (phase: OpeningPhase | null) => void
  /** What the scene gave to skip its opening. */
  skipScene: Mock<() => void>
}

/** Enters the page at `path` as the first thing after a page load, and waits for its scene. */
async function enter(path: string): Promise<Entered> {
  const fake = fakeFactory()
  const user = userEvent.setup()
  openAt(path, Loaded)
  await waitFor(() => {
    const { open, show } = fake.latest().scene
    expect(open.mock.calls.length + show.mock.calls.length).toBe(1)
  })
  const { scene } = fake.latest()
  return {
    user,
    scene,
    tell: (phase) => {
      const report = scene.open.mock.lastCall?.[0]
      if (report === undefined) throw new Error('The opening was not asked for')
      act(() => {
        report(phase)
      })
    },
    skipScene: fake.latest().skip,
  }
}

function nextButton(): HTMLElement | null {
  return screen.queryByRole('button', { name: 'Next' })
}

/** The step is on the screen, with its transport and settings, and nothing of the opening is left. */
function expectFirstStep(): void {
  expect(shownStep()).toBe('1.0 A turn begins')
  expect(nextButton()).toBeInTheDocument()
  expect(screen.getByRole('group', { name: UI.settings.name })).toBeInTheDocument()
  expect(screen.queryByText(TITLE)).toBeNull()
}

describe('the opening sequence', () => {
  it('plays when the page is entered at its own address', async () => {
    const { scene } = await enter('/how-it-works')

    expect(scene.open).toHaveBeenCalledTimes(1)
    expect(scene.show).not.toHaveBeenCalled()
  })

  it('shows the title card, and no panel, transport or settings yet', async () => {
    await enter('/how-it-works')

    for (const line of [
      'KingsTurn · How it works',
      TITLE,
      'from a position on the board to a move, and to the engine that judges it.',
      'Any key to skip',
    ])
      expect(screen.getByText(line)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    expect(nextButton()).toBeNull()
    expect(screen.queryByRole('group', { name: UI.settings.name })).toBeNull()
  })

  it('lets the title come in before the scene is made, which holds everything up', async () => {
    let comeIn: () => void = () => {}
    const finished = new Promise<void>((resolve) => {
      comeIn = resolve
    })
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- jsdom has no `Animation` to make one of, and the page reads only when it ends
    const fade = { finished } as unknown as Animation
    vi.spyOn(Element.prototype, 'getAnimations').mockReturnValue([fade])
    const fake = fakeFactory()
    openAt('/how-it-works', Loaded)
    await screen.findByText(TITLE)
    await act(async () => {
      await Promise.resolve()
    })
    expect(loadScene).toHaveBeenCalled()
    expect(fake.create).not.toHaveBeenCalled()

    comeIn()

    await waitFor(() => {
      expect(fake.create).toHaveBeenCalledTimes(1)
    })
  })

  it('brings the panel, the transport and the settings as the film ends', async () => {
    const { tell } = await enter('/how-it-works')

    tell('picture')
    expect(nextButton()).toBeNull()
    tell('arrival')

    expect(shownStep()).toBe('1.0 A turn begins')
    expect(nextButton()).toBeInTheDocument()
    expect(screen.getByRole('group', { name: UI.settings.name })).toBeInTheDocument()
  })

  it('ends on the first step, which the scene is not asked for again', async () => {
    const { scene, tell, user } = await enter('/how-it-works')
    tell('arrival')

    tell(null)

    expectFirstStep()
    expect(scene.show).not.toHaveBeenCalled()
    await user.keyboard('{ArrowRight}')
    expect(lastShown(scene)).toEqual(['position-board', 'step', 'travel'])
  })
})

describe('the opening sequence does not play', () => {
  it.each([
    ['a step’s address', '/how-it-works/model-tokens', 'model-tokens'],
    ['the long address of the first step', '/how-it-works/position-start', 'position-start'],
    ['an unknown address', '/how-it-works/nonsense', 'position-start'],
    ['an unknown address with more parts', '/how-it-works/no/such/step', 'position-start'],
    ['the view of all six', '/how-it-works/all', 'position-start'],
  ])('at %s', async (_, path, step) => {
    const { scene } = await enter(path)

    expect(scene.open).not.toHaveBeenCalled()
    expect(lastShown(scene)[0]).toBe(step)
    expect(screen.queryByText(TITLE)).toBeNull()
  })

  it.each([
    ['Previous', /^Previous/],
    ['the map', /^Pawn: the position/],
    ['Reset', /^Reset/],
  ])('on %s back to the first step', async (_, name) => {
    const { user, scene } = await enter('/how-it-works/position-board')

    await user.click(screen.getByRole('button', { name }))

    expect(shownStep()).toBe('1.0 A turn begins')
    expect(scene.open).not.toHaveBeenCalled()
    expect(screen.queryByText(TITLE)).toBeNull()
  })

  it('the second time the page is entered', async () => {
    const { user } = await enter('/how-it-works')
    await user.keyboard(' ')
    const again = fakeFactory()
    const main = () => within(screen.getByRole('navigation', { name: 'Main' }))
    await user.click(main().getByRole('link', { name: 'Home' }))

    await user.click(main().getByRole('link', { name: 'How it works' }))

    await waitFor(() => {
      expect(again.latest().scene.show).toHaveBeenCalledTimes(1)
    })
    expect(again.latest().scene.open).not.toHaveBeenCalled()
    expect(lastShown(again.latest().scene)).toEqual(['position-start', 'step', 'jump'])
    expectFirstStep()
  })

  it('with reduced motion', async () => {
    setPrefersReducedMotion(true)

    const { scene } = await enter('/how-it-works')

    expect(scene.open).not.toHaveBeenCalled()
    expect(lastShown(scene)).toEqual(['position-start', 'step', 'jump'])
    expectFirstStep()
  })

  it('in text-only mode, nor when the picture comes later', async () => {
    setWindowSize(1000, 700)
    const fake = fakeFactory()
    openAt('/how-it-works', Loaded)
    expect(await screen.findByText(UI.textOnly.small)).toBeInTheDocument()
    expect(shownStep()).toBe('1.0 A turn begins')
    expect(screen.queryByText(TITLE)).toBeNull()

    act(() => {
      setWindowSize(LARGE.width, LARGE.height)
    })

    await waitFor(() => {
      expect(fake.create).toHaveBeenCalledTimes(1)
    })
    expect(fake.latest().scene.open).not.toHaveBeenCalled()
  })
})

describe('skipping the opening sequence', () => {
  it.each([
    ['a letter', 'x'],
    ['the space bar', ' '],
    ['Escape', '{Escape}'],
    ['the key for Next', '{ArrowRight}'],
    ['Tab', '{Tab}'],
  ])('works with %s, which does nothing else', async (_, key) => {
    const { user, scene, skipScene } = await enter('/how-it-works')

    await user.keyboard(key)

    expectFirstStep()
    expect(skipScene).toHaveBeenCalledTimes(1)
    expect(scene.show).not.toHaveBeenCalled()
    expect(document.body).toHaveFocus()
  })

  it('leaves what has the focus alone', async () => {
    const { user } = await enter('/how-it-works')
    screen.getByRole('link', { name: 'KingsTurn' }).focus()

    await user.keyboard('{Enter}')

    expectFirstStep()
    expect(window.location.pathname).toBe('/how-it-works')
  })

  it('ignores the repeats of a key that is held down, before and after', async () => {
    await enter('/how-it-works')

    // Enter on the link that led here, still held.
    fireEvent.keyDown(document.body, { key: 'Enter', repeat: true })
    expect(screen.getByText(TITLE)).toBeInTheDocument()

    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true })
    expectFirstStep()
  })

  it('lets the key that skipped it repeat again once it is pressed anew', async () => {
    await enter('/how-it-works')
    fireEvent.keyDown(document.body, { key: 'ArrowRight' })

    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true })

    expect(shownStep()).toMatch(/^1\.2 /)
  })

  it('leaves the browser its own shortcuts', async () => {
    await enter('/how-it-works')

    // `fireEvent` returns false when the page prevented what the key does.
    expect(fireEvent.keyDown(document.body, { key: 'F5' })).toBe(true)
    expectFirstStep()
  })

  it('works with a click or a tap', async () => {
    const { user, scene, skipScene } = await enter('/how-it-works')

    await user.click(screen.getByText(TITLE))

    expectFirstStep()
    expect(skipScene).toHaveBeenCalledTimes(1)
    expect(scene.show).not.toHaveBeenCalled()
  })

  it('works before the picture has loaded, which then shows the first step at once', async () => {
    let arrive: (create: CreateScene) => void = () => {}
    const fake = fakeFactory()
    loadScene.mockReturnValue(
      new Promise((resolve) => {
        arrive = resolve
      }),
    )
    const user = userEvent.setup()
    openAt('/how-it-works', Loaded)
    await screen.findByText(TITLE)

    await user.keyboard('x')
    expectFirstStep()
    await act(async () => {
      arrive(fake.create)
      await Promise.resolve()
    })
    await waitFor(() => {
      expect(fake.create).toHaveBeenCalledTimes(1)
    })

    expect(fake.latest().scene.open).not.toHaveBeenCalled()
    expect(lastShown(fake.latest().scene)).toEqual(['position-start', 'step', 'jump'])
  })
})

describe('the opening sequence gives way to the words', () => {
  it('when the picture takes too long to load (design 3.4)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    loadScene.mockReturnValue(new Promise(() => {}))
    openAt('/how-it-works', Loaded)
    await vi.waitFor(() => {
      expect(screen.getByText(TITLE)).toBeInTheDocument()
    })
    // The effect that starts the wait may still be due.
    await act(async () => {
      await Promise.resolve()
    })

    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.getByText(TITLE)).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1000)
    })

    expectFirstStep()
  })

  it('when the picture cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    loadScene.mockRejectedValue(new TypeError('Failed to fetch'))
    openAt('/how-it-works', Loaded)

    expect(await screen.findByText(UI.textOnly.lost)).toBeInTheDocument()
    expect(shownStep()).toBe('1.0 A turn begins')
    expect(screen.queryByText(TITLE)).toBeNull()
  })

  it('when the system begins to ask for reduced motion', async () => {
    const { skipScene } = await enter('/how-it-works')

    act(() => {
      setPrefersReducedMotion(true)
    })

    expectFirstStep()
    expect(skipScene).toHaveBeenCalledTimes(1)
  })
})
