// The "How it works" page in words (design 3, 4, 5, 18 and 19.1, #293), rendered through the whole
// App at an address. jsdom draws no WebGL, so the page is in its text-only layout: these tests read
// the words.
import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import { nth } from '@/test/nth.ts'
import { exampleTokens, exampleTurn } from './facts'
import { STEP_WORDS, UI } from './words.ts'

// The App loads the page on demand: load it once up front, so no test spends its `findBy…` budget
// transforming it.
beforeAll(() => import('.'))

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

/** The step panel: the region named by the step's title. */
function panel() {
  return screen.getByRole('region', { name: /^\d\.\d / })
}

// The Queen's steps (design 6.4), with a piece of what the point carries that comes from the facts.
const QUEEN_STEPS = [
  {
    number: '3.0',
    title: 'The prompt arrives',
    caption: /For the model they are one text\./,
    changed: 'Nothing yet. This is exactly what the AI setup sends.',
    carries:
      'Position (FEN): rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5',
  },
  {
    number: '3.1',
    title: 'Cut into tokens',
    caption: /The position falls apart into odd pieces: rn · 1 · q · k · bn\./,
    changed:
      'The same text, now 711 tokens: 628 for the instructions and tools, 83 for the turn message.',
    carries: '83 tokens',
  },
  {
    number: '3.2',
    title: 'Weighed in layers',
    caption: /KingsTurn cannot see inside\./,
    changed:
      'Nothing KingsTurn can read. Inside, every token is now a list of numbers, changed by each layer’s weights.',
    carries: '83 tokens',
  },
  {
    number: '3.3',
    title: 'Written piece by piece',
    caption: /The answer is written one token at a time\./,
    changed: 'New text, written by the model: 26 tokens.',
    carries: '26 tokens',
  },
  {
    number: '3.4',
    title: 'A request, not a move',
    caption: /Its first answer asks for a tool: get_legal_moves\./,
    changed: 'The answer is complete. It ends where the stop sequence </tool_call> begins.',
    carries: 'stopped here',
  },
]

describe('stepping', () => {
  it('goes through the steps with Next, each with its words and what the point carries', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    for (const [index, step] of QUEEN_STEPS.entries()) {
      if (index > 0) await user.click(screen.getByRole('button', { name: 'Next' }))
      const region = panel()
      expect(within(region).getByRole('heading', { level: 2 })).toHaveTextContent(
        `${step.number} ${step.title}`,
      )
      expect(within(region).getByText(step.caption)).toBeInTheDocument()
      expect(within(region).getByText(step.changed)).toBeInTheDocument()
      const carried = within(region).getByRole('group', { name: 'The point carries' })
      expect(
        within(carried).queryAllByText(step.carries, { exact: false }).length +
          within(carried).queryAllByRole('list', { name: step.carries }).length,
      ).toBeGreaterThan(0)
    }
  })

  it('shows the tokens as chips: the turn message’s 83, the answer’s 26, then the stop', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-tokens')

    const tokens = await screen.findByRole('list', { name: '83 tokens' })
    expect(within(tokens).getAllByRole('listitem')).toHaveLength(83)
    expect(
      within(tokens)
        .getAllByRole('listitem')
        .slice(0, 3)
        .map((chip) => chip.textContent),
    ).toEqual(['Position', '·(', 'F'])
    expect(
      within(panel()).getByText('+ 628 tokens of instructions and tools before these'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    const answer = screen.getByRole('list', { name: '26 tokens' })
    expect(within(answer).getAllByRole('listitem')[0]).toHaveTextContent('Let')

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(within(panel()).getByText('</tool_call>')).toBeInTheDocument()
    expect(within(panel()).getByText('stopped here')).toBeInTheDocument()
  })

  // A disabled button would drop the focus to the page at the ends; the buttons say they are
  // disabled and keep it, so the focus stays on Next while the reader steps (design 18).
  it('goes back with Previous, and disables the buttons at the ends without losing the focus', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    const previous = await screen.findByRole('button', { name: 'Previous' })
    const next = screen.getByRole('button', { name: 'Next' })

    expect(previous).toHaveAttribute('aria-disabled', 'true')
    await user.click(next)
    expect(previous).not.toHaveAttribute('aria-disabled')
    await user.click(previous)
    expect(shownStep()).toBe('3.0 The prompt arrives')
    expect(previous).toHaveFocus()
    await user.click(previous)
    expect(shownStep()).toBe('3.0 The prompt arrives')

    for (let step = 0; step < 5; step++) await user.click(next)
    expect(shownStep()).toBe('3.4 A request, not a move')
    expect(next).toHaveAttribute('aria-disabled', 'true')
    expect(next).toHaveFocus()
  })
})

/** The step the panel shows, as "3.1 Cut into tokens". */
function shownStep() {
  return within(panel()).getByRole('heading', { level: 2 }).textContent.replace(/\s+/g, ' ').trim()
}

describe('addresses', () => {
  it('follows the step, replacing the address instead of pushing a new one', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    const next = await screen.findByRole('button', { name: 'Next' })
    const entries = window.history.length

    await user.click(next)
    expect(window.location.pathname).toBe('/how-it-works/model-tokens')
    await user.click(next)
    expect(window.location.pathname).toBe('/how-it-works/model-weights')
    await user.click(screen.getByRole('button', { name: 'Previous' }))
    await user.click(screen.getByRole('button', { name: 'Previous' }))

    expect(window.location.pathname).toBe('/how-it-works')
    expect(window.history.length).toBe(entries)
  })

  it('opens the step an address names', async () => {
    renderAt('/how-it-works/model-writing')

    await screen.findByRole('heading', { level: 1, name: 'How it works' })
    expect(shownStep()).toBe('3.3 Written piece by piece')
  })

  it.each([
    '/how-it-works/no-such-step',
    '/how-it-works/model-arrive',
    '/how-it-works/model-tokens/extra',
  ])('opens the first step at %s, under the page’s own address', async (path) => {
    renderAt(path)

    await screen.findByRole('heading', { level: 1, name: 'How it works' })
    expect(shownStep()).toBe('3.0 The prompt arrives')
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

    expect(shownStep()).toBe('3.0 The prompt arrives')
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
    expect(shownStep()).toBe('3.2 Weighed in layers')
    await user.keyboard('{ArrowLeft}{ArrowLeft}')

    expect(shownStep()).toBe('3.0 The prompt arrives')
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

describe('the explanation card', () => {
  it('opens the step’s card with its four parts, and moves the focus to its close button', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-weights')

    await user.click(await screen.findByRole('button', { name: 'About this part' }))

    const card = screen.getByRole('dialog', { name: 'Weighed in layers' })
    expect(within(card).getByText('Inside the Queen · 3.2')).toBeInTheDocument()
    expect(
      within(card)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(['Runs in', 'What it is', 'Why it exists', 'Why it is built this way'])
    expect(within(card).getByText('Microsoft Foundry, inside the model.')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Close' })).toHaveFocus()
  })

  it('keeps "Technical details" closed until it is opened', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-writing')
    await user.click(await screen.findByRole('button', { name: 'About this part' }))
    const card = screen.getByRole('dialog', { name: 'Written piece by piece' })
    const details = within(card).getByText('Technical details').closest('details')

    expect(details).not.toHaveAttribute('open')
    await user.click(within(card).getByText('Technical details'))

    expect(details).toHaveAttribute('open')
    // The first answer as it came back, from the facts.
    expect(within(card).getByText(/"name": "get_legal_moves"/)).toBeInTheDocument()
  })

  it('shows the request as it is sent in the model’s technical details', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    await user.click(await screen.findByRole('button', { name: 'About this part' }))
    const card = screen.getByRole('dialog', { name: 'The model' })

    await user.click(within(card).getByText('Technical details'))

    const request = within(card).getByText(/"max_completion_tokens": 8000/)
    expect(request).toHaveTextContent('… 2,469 characters, 628 tokens …')
    expect(request).toHaveTextContent('"seed": "<the game’s seed>"')
    expect(
      within(card).getByText(
        'No temperature is sent: this AI setup leaves it to the provider’s default.',
      ),
    ).toBeInTheDocument()
  })

  it.each([
    ['Esc', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    [
      'its close button',
      (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole('button', { name: 'Close' })),
    ],
  ])('closes with %s and gives the focus back to "About this part"', async (_, close) => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-tokens')
    const about = await screen.findByRole('button', { name: 'About this part' })
    await user.click(about)

    await close(user)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(about).toHaveFocus()
  })

  it('stays open when an arrow key cannot step any further', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-request')
    await user.click(await screen.findByRole('button', { name: 'About this part' }))

    await user.keyboard('{ArrowRight}')

    expect(screen.getByRole('dialog', { name: 'Written piece by piece' })).toBeInTheDocument()
  })

  it('stays open when Esc closes the top bar’s queue first', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-tokens')
    await user.click(await screen.findByRole('button', { name: 'About this part' }))
    await user.click(screen.getByRole('button', { name: 'Game queue: Idle' }))
    await screen.findByRole('region', { name: 'Game queue' })

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('region', { name: 'Game queue' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Cut into tokens' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('names the turn message’s tokens in its technical details apart from the panel’s', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-tokens')
    await user.click(await screen.findByRole('button', { name: 'About this part' }))
    const card = screen.getByRole('dialog', { name: 'Cut into tokens' })

    await user.click(within(card).getByText('Technical details'))

    expect(screen.getAllByRole('list', { name: '83 tokens' })).toHaveLength(1)
    expect(within(card).getAllByRole('listitem')).toHaveLength(83)
  })

  it('closes when the step changes', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-tokens')
    await user.click(await screen.findByRole('button', { name: 'About this part' }))

    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(shownStep()).toBe('3.2 Weighed in layers')
  })
})

describe('the map and Reset', () => {
  it('has one bar per piece that has steps, which shows what is done and goes to its first step', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-weights')
    const map = await screen.findByRole('list', { name: 'The six pieces' })
    const bars = within(map).getAllByRole('button')

    expect(bars.map((bar) => bar.getAttribute('aria-label'))).toEqual([
      'Queen: the model, steps 3.0 to 3.4',
    ])
    // Three of the Queen's five steps are reached.
    expect(bars[0]?.querySelector('[data-done]')).toHaveStyle({ width: '60%' })

    await user.click(
      within(map).getByRole('button', { name: 'Queen: the model, steps 3.0 to 3.4' }),
    )

    expect(shownStep()).toBe('3.0 The prompt arrives')
  })

  it('goes to the first step with Reset, and closes the card', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-request')
    await user.click(await screen.findByRole('button', { name: 'About this part' }))

    await user.click(screen.getByRole('button', { name: 'Reset' }))

    expect(shownStep()).toBe('3.0 The prompt arrives')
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
      '3.0 The prompt arrives',
    )

    await user.click(screen.getByRole('button', { name: 'Next' }))

    const live = within(screen.getByRole('main')).getByRole('status')
    expect(live).toHaveTextContent('3.1 Cut into tokens')
    expect(live).toHaveAttribute('aria-live', 'polite')
  })

  it('shows the illustrative note on every step', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    const next = await screen.findByRole('button', { name: 'Next' })

    for (let step = 0; step < QUEEN_STEPS.length; step++) {
      if (step > 0) await user.click(next)
      expect(
        within(panel()).getByText(
          'Illustrative turn. The model’s words are invented; every prompt, tool answer, limit and number is KingsTurn’s own.',
        ),
      ).toBeVisible()
    }
  })
})

// Design 16.4: every number typed in the words is compared with the facts. When the facts change,
// the failure names the text to edit and what it should say.
describe('the words agree with the facts', () => {
  const grouped = new Intl.NumberFormat('en')
  const NUMBER_WORDS = [
    'zero',
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
  ]
  const { counts } = exampleTokens

  it.each([
    [
      'words.ts STEP_WORDS["model-tokens"].changed',
      STEP_WORDS['model-tokens'].changed,
      [
        `now ${grouped.format(nth(counts.calls, 0).total)} tokens`,
        `${grouped.format(counts.systemMessage)} for the instructions and tools`,
        `${grouped.format(counts.turnMessage)} for the turn message`,
      ],
    ],
    [
      'words.ts STEP_WORDS["model-writing"].changed',
      STEP_WORDS['model-writing'].changed,
      [`${String(exampleTokens.answers[0].length)} tokens`],
    ],
    [
      'words.ts STEP_WORDS["model-request"].caption',
      STEP_WORDS['model-request'].caption,
      [
        `asks for a tool: ${nth(exampleTurn.toolCalls, 0).name}.`,
        `stops at ${exampleTurn.setup.stop}`,
      ],
    ],
    [
      'words.ts STEP_WORDS["model-tokens"].caption',
      STEP_WORDS['model-tokens'].caption,
      [
        // Five tokens of the FEN in a row, as the tokenizer cut them.
        (() => {
          const start = exampleTokens.turnMessage.indexOf(' rn')
          return exampleTokens.turnMessage
            .slice(start, start + 5)
            .map((token) => token.trim())
            .join(' · ')
        })(),
      ],
    ],
    [
      'words.ts UI.carries.systemRest',
      UI.carries.systemRest,
      [
        `the ${nth(NUMBER_WORDS, exampleTurn.setup.tools.length)} tools on offer`,
        `${grouped.format(counts.systemMessage)} tokens in all`,
      ],
    ],
    [
      'words.ts UI.carries.tokensBefore',
      UI.carries.tokensBefore,
      [`+ ${grouped.format(counts.systemMessage)} tokens`],
    ],
  ])('%s', (where, text, says) => {
    for (const fact of says) {
      expect(text, `Edit ${where}: it should say "${fact}"`).toContain(fact)
    }
  })
})

describe('loading', () => {
  it('is not downloaded with the other pages, only on demand', async () => {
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
  }, 30_000)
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
