// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The scene the reader can touch, as the page sees it (design 4, 5, 7.1 to 7.3 and 19.1, #299): a
// click on a part or on nothing, the tip under the pointer, and Reset where the reader already is.
// Only the scene's factory is replaced, by a fake that calls back as the real one does.
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { setPrefersReducedMotion, setWindowSize } from '@/test/matchMedia.ts'
import { fakeFactory, LARGE, type FakeScene } from './fakeScene.ts'
import type { SceneOptions } from './sceneContract.ts'
import { renderAt } from './testHelpers.tsx'
import type { CardId } from './tour.ts'

vi.mock('./loadScene.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./loadScene.ts')>()
  return { loadScene: vi.fn(actual.loadScene) }
})

beforeAll(() => import('.'))

/** The page at `path` in a large window with a fake scene that the reader can touch. */
async function openWithScene(path: string): Promise<{
  user: UserEvent
  scene: FakeScene
  options: SceneOptions
  /** The reader clicks a part of the picture, or nothing. */
  pick: (card: CardId | null) => void
  /** The pointer moves over a part of the picture, or over nothing. */
  hover: (card: CardId | null) => void
}> {
  setPrefersReducedMotion(false)
  setWindowSize(LARGE.width, LARGE.height)
  const fake = fakeFactory()
  const user = userEvent.setup()
  renderAt(path)
  await waitFor(() => {
    expect(fake.create).toHaveBeenCalledTimes(1)
  })
  const { options, scene } = fake.latest()
  return {
    user,
    scene,
    options,
    pick: (card) => {
      act(() => {
        options.on.pick(card)
      })
    },
    hover: (card) => {
      act(() => {
        options.on.hover(card, 700, 300)
      })
    },
  }
}

const about = () => screen.getByRole('button', { name: 'About this part' })

describe('a click in the picture', () => {
  it.each([
    ['model', 'The model'],
    ['tokens', 'Cut into tokens'],
    ['weights', 'Weighed in layers'],
    ['writing', 'Written piece by piece'],
    ['channel', 'A channel'],
    ['point', 'One decision'],
  ] as const)('on the part %s opens the card "%s"', async (card, title) => {
    const { pick } = await openWithScene('/how-it-works/model-arrive')

    pick(card)

    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
  })

  it('on nothing closes the open card, and the focus returns to "About this part"', async () => {
    const { pick } = await openWithScene('/how-it-works/model-arrive')
    pick('model')

    pick(null)

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(about()).toHaveFocus()
  })

  it('gives the focus to "About this part" when its card is closed with Esc', async () => {
    const { user, pick } = await openWithScene('/how-it-works/model-arrive')
    pick('point')

    await user.keyboard('{Escape}')

    expect(about()).toHaveFocus()
  })

  it('forgets the label that opened the card before', async () => {
    const { user, pick } = await openWithScene('/how-it-works/model-arrive')
    await user.click(screen.getByRole('button', { name: /^Queen The model/ }))
    pick('channel')

    await user.keyboard('{Escape}')

    expect(about()).toHaveFocus()
  })

  it('on nothing gives the focus back to the label that opened the card', async () => {
    const { user, pick } = await openWithScene('/how-it-works/model-arrive')
    const label = screen.getByRole('button', { name: /^Queen The model/ })
    await user.click(label)

    pick(null)

    expect(label).toHaveFocus()
  })

  it('on nothing leaves the opened piece open', async () => {
    const { user, pick } = await openWithScene('/how-it-works/model-arrive')
    await user.click(screen.getByRole('button', { name: 'Look inside' }))

    pick(null)

    expect(screen.getByRole('button', { name: 'Close the piece' })).toBeInTheDocument()
  })

  it('on another part opens its card with "Technical details" closed again', async () => {
    const { user, pick } = await openWithScene('/how-it-works/model-arrive')
    pick('model')
    await user.click(screen.getByText('Technical details'))

    pick('point')

    expect(screen.getByText('Technical details').closest('details')).not.toHaveAttribute('open')
  })
})

describe('the cards of the channel and the point', () => {
  const PARTS = ['Runs in', 'What it is', 'Why it exists', 'Why it is built this way']

  /** Opens "Technical details" of the card that is open. */
  async function technical(user: UserEvent): Promise<HTMLElement> {
    const card = screen.getByRole('dialog')
    const parts = within(card).getAllByRole('heading', { level: 3 })
    expect(parts.map((part) => part.textContent)).toEqual(PARTS)
    await user.click(within(card).getByText('Technical details'))
    return card
  }

  it('say what the three colours mean', async () => {
    const { user, pick } = await openWithScene('/how-it-works/model-arrive')
    pick('channel')

    const card = await technical(user)

    expect(within(card).getByText('Between the pieces')).toBeInTheDocument()
    expect(
      within(card)
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual(['text on its way to the model', 'text the model wrote', 'the referee'])
  })

  it('list the steps from 1.0 up to the current one', async () => {
    const { user, pick } = await openWithScene('/how-it-works/position-fen')
    pick('point')

    const card = await technical(user)

    expect(within(card).getByText('The point of light')).toBeInTheDocument()
    expect(
      within(card)
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual(['1.0 A turn begins', '1.1 The board', '1.2 One line of text'])
  })
})

describe('the same two cards without a pointer, beside the picture', () => {
  it('open from "The point carries" and from there, and the focus returns to it', async () => {
    const { user } = await openWithScene('/how-it-works/model-arrive')
    const carries = screen.getByRole('button', { name: 'The point carries' })

    carries.focus()
    await user.keyboard('{Enter}')
    screen.getByRole('button', { name: 'A channel' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('dialog', { name: 'A channel' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(carries).toHaveFocus()
  })
})

describe('the tip', () => {
  it('names the part under the pointer, and goes when the pointer leaves it', async () => {
    const { hover } = await openWithScene('/how-it-works/model-arrive')
    expect(screen.queryByRole('tooltip')).toBeNull()

    hover('model')
    expect(screen.getByRole('tooltip')).toHaveTextContent('The model')
    hover('point')
    expect(screen.getByRole('tooltip')).toHaveTextContent('One decision')

    hover(null)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('goes with the picture when the window becomes too small', async () => {
    const { hover } = await openWithScene('/how-it-works/model-arrive')
    hover('model')

    act(() => {
      setWindowSize(1000, 768)
    })

    await waitFor(() => {
      expect(screen.queryByRole('tooltip')).toBeNull()
    })
  })
})

describe('Reset', () => {
  it('asks the scene for the first step again when the reader is there, to straighten the camera', async () => {
    const { user, scene, options } = await openWithScene('/how-it-works')
    act(() => {
      options.on.rest({ step: 'position-start', mode: 'step' })
    })

    await user.click(screen.getByRole('button', { name: 'Reset' }))

    expect(scene.show.mock.calls).toEqual([
      [{ step: 'position-start', mode: 'step' }, 'jump'],
      [{ step: 'position-start', mode: 'step' }, 'jump'],
    ])
  })
})
