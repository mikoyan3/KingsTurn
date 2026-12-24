// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// How the reader gets around the "How it works" page (design 3.1, 3.2, 3.4, 4.2, 5 and 18, #293):
// the address, the keys, the map and Reset, rendered through the whole App, in the text-only layout.
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { panel, renderAt, shownStep } from './testHelpers.tsx'
import { STEPS } from './tour.ts'

beforeAll(() => import('.'))

describe('addresses', () => {
  it('follows the step, replacing the address instead of pushing a new one', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    const next = await screen.findByRole('button', { name: 'Next' })
    const entries = window.history.length

    await user.click(next)
    expect(window.location.pathname).toBe('/how-it-works/position-board')
    await user.click(next)
    expect(window.location.pathname).toBe('/how-it-works/position-fen')
    await user.click(screen.getByRole('button', { name: 'Previous' }))
    await user.click(screen.getByRole('button', { name: 'Previous' }))

    expect(window.location.pathname).toBe('/how-it-works')
    expect(window.history.length).toBe(entries)
  })

  it.each([
    ['/how-it-works/model-writing', '3.3 Written piece by piece'],
    ['/how-it-works/model-arrive', '3.0 The prompt arrives'],
    ['/how-it-works/setup-tools', '2.3 The tools on offer'],
    ['/how-it-works/tools-decision', '4.7 The decision'],
  ])('opens the step the address %s names', async (path, shown) => {
    renderAt(path)

    await screen.findByRole('heading', { level: 1, name: 'How it works' })
    expect(shownStep()).toBe(shown)
    expect(window.location.pathname).toBe(path)
  })

  it.each([
    '/how-it-works/no-such-step',
    '/how-it-works/position-start',
    '/how-it-works/model-tokens/extra',
  ])('opens the first step at %s, under the page’s own address', async (path) => {
    renderAt(path)

    await screen.findByRole('heading', { level: 1, name: 'How it works' })
    expect(shownStep()).toBe('1.0 A turn begins')
    await vi.waitFor(() => {
      expect(window.location.pathname).toBe('/how-it-works')
    })
  })

  it('goes to the first step when the top bar’s link is followed from inside the page', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-request')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    await user.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'How it works',
      }),
    )

    expect(shownStep()).toBe('1.0 A turn begins')
  })
})

describe('keys', () => {
  it('steps with → and ←, and keeps the focus on Next', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    const next = await screen.findByRole('button', { name: 'Next' })

    await user.click(next)
    expect(next).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(shownStep()).toBe('1.2 One line of text')
    await user.keyboard('{ArrowLeft}{ArrowLeft}')

    expect(shownStep()).toBe('1.0 A turn begins')
    expect(next).toHaveFocus()
  })

  it.each([
    ['a text field', () => Object.assign(document.createElement('input'), { type: 'text' })],
    [
      'a slider',
      () => {
        const slider = document.createElement('div')
        slider.setAttribute('role', 'slider')
        slider.tabIndex = 0
        return slider
      },
    ],
    [
      'a menu',
      () => {
        const item = document.createElement('div')
        item.setAttribute('role', 'menuitem')
        item.tabIndex = 0
        return item
      },
    ],
  ])('leaves the arrows to %s', async (_, make) => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-tokens')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })
    const control = document.body.appendChild(make())
    onTestFinished(() => {
      control.remove()
    })

    control.focus()
    await user.keyboard('{ArrowRight}{ArrowLeft}{ArrowLeft}')

    expect(shownStep()).toBe('3.1 Cut into tokens')
  })

  it('does nothing for a letter', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-tokens')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    await user.keyboard('nproNPRO ')

    expect(shownStep()).toBe('3.1 Cut into tokens')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('the map and Reset', () => {
  it('has one bar per piece that has steps, which shows what is done and goes to its first step', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-weights')
    const map = await screen.findByRole('list', { name: 'The six pieces' })
    const bars = within(map).getAllByRole('button')

    expect(bars.map((bar) => bar.getAttribute('aria-label'))).toEqual([
      'Pawn: the position, steps 1.0 to 1.3',
      'Bishop: the AI setup, steps 2.0 to 2.4',
      'Queen: the model, steps 3.0 to 3.4',
      'Knight: the tools, steps 4.0 to 4.7',
      'Rook: the rules and the record, steps 5.0 to 5.4',
      'King: the referee, steps 6.0 to 6.3',
    ])
    // The Pawn and the Bishop are done, three of the Queen's five steps are reached, the others
    // not yet.
    expect(bars.map((bar) => bar.querySelector('[data-done]')?.getAttribute('style'))).toEqual([
      'width: 100%;',
      'width: 100%;',
      'width: 60%;',
      'width: 0%;',
      'width: 0%;',
      'width: 0%;',
    ])
    expect(bars.map((bar) => bar.getAttribute('aria-current'))).toEqual([
      null,
      null,
      'step',
      null,
      null,
      null,
    ])

    await user.click(
      within(map).getByRole('button', { name: 'King: the referee, steps 6.0 to 6.3' }),
    )
    expect(shownStep()).toBe('6.0 Asleep until the game is over')
    await user.click(
      within(map).getByRole('button', { name: 'Rook: the rules and the record, steps 5.0 to 5.4' }),
    )
    expect(shownStep()).toBe('5.0 Still only text')
    await user.click(
      within(map).getByRole('button', { name: 'Knight: the tools, steps 4.0 to 4.7' }),
    )
    expect(shownStep()).toBe('4.0 The answer reaches the tools')
    await user.click(
      within(map).getByRole('button', { name: 'Bishop: the AI setup, steps 2.0 to 2.4' }),
    )
    expect(shownStep()).toBe('2.0 The message reaches the AI setup')
  })

  it('goes to the first step with Reset, and closes the card', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-request')
    await user.click(await screen.findByRole('button', { name: 'About this part' }))

    await user.click(screen.getByRole('button', { name: 'Reset' }))

    expect(shownStep()).toBe('1.0 A turn begins')
    expect(window.location.pathname).toBe('/how-it-works')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('accessibility', () => {
  it('has a hidden h1, the step title as h2, and says the new step in a polite live region', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    const h1 = await screen.findByRole('heading', { level: 1, name: 'How it works' })
    expect(h1).toHaveClass('sr-only')
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent(
      '1.0 A turn begins',
    )

    await user.click(screen.getByRole('button', { name: 'Next' }))

    const live = within(screen.getByRole('main')).getByRole('status')
    expect(live).toHaveTextContent('1.1 The board')
    expect(live).toHaveAttribute('aria-live', 'polite')
  })

  it('shows the illustrative note on every step', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    const next = await screen.findByRole('button', { name: 'Next' })

    for (let step = 0; step < STEPS.length; step++) {
      if (step > 0) await user.click(next)
      expect(
        within(panel()).getByText(
          'Illustrative turn. The model’s words are invented; every prompt, tool answer, limit and number is KingsTurn’s own.',
        ),
      ).toBeVisible()
    }
  })
})

describe('loading', () => {
  // The App is imported afresh, which takes longer than a test's usual budget.
  const FRESH_IMPORT_TIMEOUT_MS = 30_000

  it(
    'is not downloaded with the other pages, only on demand',
    async () => {
      // The app's own modules import every page; a feature that arrives with them is in the first
      // download of every page (design 3.4).
      const loaded: string[] = []
      vi.doMock('@/features/how-it-works', () => {
        loaded.push('how-it-works')
        return {}
      })
      onTestFinished(() => {
        vi.doUnmock('@/features/how-it-works')
      })
      vi.resetModules()

      await import('@/app/App.tsx')

      expect(loaded).toEqual([])
    },
    FRESH_IMPORT_TIMEOUT_MS,
  )
})

describe('the How it works link', () => {
  it('comes last in the top bar, with its icon, and opens the page', async () => {
    const user = userEvent.setup()
    renderAt('/')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link')
    const link = links.at(-1)

    expect(link).toHaveTextContent('How it works')
    expect(link?.querySelector('svg[aria-hidden="true"]')).not.toBeNull()

    await user.click(within(nav).getByRole('link', { name: 'How it works' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'How it works' }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/how-it-works')
  })

  it.each(['/how-it-works', '/how-it-works/model-tokens'])('is current on %s', async (path) => {
    renderAt(path)

    await screen.findByRole('heading', { level: 1, name: 'How it works' })
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'How it works' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })
})
