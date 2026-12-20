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
import { CARDS, STEP_WORDS, TECHNICAL, UI } from './words.ts'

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

// The steps built so far (design 6.2 to 6.5), each with a piece of what the point carries that comes
// from the facts.
const STEPS = [
  {
    number: '1.0',
    title: 'A turn begins',
    caption: /It is White’s fifth move\./,
    changed: 'Nothing is written yet. The point starts here.',
    carries: '4. Nc3 g6',
  },
  {
    number: '1.1',
    title: 'The board',
    caption: /The model never sees this board: KingsTurn gives it text only\./,
    changed: 'Nothing: this is the position as the game runner holds it.',
    carries: 'White to move, move 5',
  },
  {
    number: '1.2',
    title: 'One line of text',
    caption: /called a FEN/,
    changed: 'The board is now one line of 70 characters.',
    carries: 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5',
  },
  {
    number: '1.3',
    title: 'The turn message',
    caption: /The AI setup has a template with four blanks/,
    changed: 'Four blanks are filled. The turn message is ready.',
    carries: "Your opponent's last move:",
  },
  {
    number: '2.0',
    title: 'The message reaches the AI setup',
    caption: /The thesis calls it the harness\./,
    changed: 'Nothing: the turn message has only moved.',
    carries: 'You play White. It is move 5.',
  },
  {
    number: '2.1',
    title: 'Instructions',
    caption: /with no chess advice in it\./,
    changed: 'The prompt now begins with three sentences of instructions.',
    carries: 'You are playing a game of chess.',
  },
  {
    number: '2.2',
    title: 'How to ask for a tool',
    caption: /These words teach it that form\./,
    changed: 'The prompt now says how to ask.',
    carries: 'Write at most one tool call block per reply',
  },
  {
    number: '2.3',
    title: 'The tools on offer',
    caption: /This one offers seven: six to look and to test, and one that plays a move\./,
    changed: 'Seven tools are described. The system message is complete.',
    carries: 'get_square_info',
  },
  {
    number: '2.4',
    title: 'One prompt',
    caption: /A prompt is everything a model gets/,
    changed: 'Two messages became one prompt of 711 tokens, the pieces a model reads (step 3.1).',
    carries: 'system message · 628 tokens',
  },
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
  {
    number: '4.0',
    title: 'The answer reaches the tools',
    caption: /before anything happens the request has to be read\./,
    changed: 'Nothing: the answer arrives exactly as the model wrote it.',
    carries: 'Let me see every legal move first.',
  },
  {
    number: '4.1',
    title: 'Is it readable?',
    caption: /It never guesses what the model may have meant\./,
    changed: 'The text became a request: get_legal_moves, with no arguments.',
    carries: 'get_legal_moves',
  },
  {
    number: '4.2',
    title: 'Which tool?',
    caption: /Any other name is refused, with the list of tools on offer\./,
    changed: 'The request is now in the hands of one tool.',
    carries: 'List legal moves',
  },
  {
    number: '4.3',
    title: 'Where the facts come from',
    caption: /but not which one is good\./,
    changed: 'A new text, written by KingsTurn: the 35 legal moves, sorted by name.',
    carries: 'Legal moves (35): Ba6, Bb3',
  },
  {
    number: '4.4',
    title: 'The answer goes back',
    caption: /It is blue once more: text on its way to the model\./,
    changed: 'The conversation grew from 2 messages to 4.',
    carries: '<tool_result>',
  },
  {
    number: '4.5',
    title: 'The model again',
    caption: /to test one move, Nxe5\./,
    changed: 'The model read 4 messages, 867 tokens, and wrote a second request.',
    carries: 'Nxe5 looks strong. Let me check it.',
  },
  {
    number: '4.6',
    title: 'Testing a move',
    caption: /Black’s 38 legal replies\. Facts again, no opinion\./,
    changed: 'Facts about the position after Nxe5. The game’s own board has not changed.',
    carries: 'Status: Black to move, not in check.',
  },
  {
    number: '4.7',
    title: 'The decision',
    caption: /It asks for submit_move with Nxe5: the tool that plays a move\./,
    changed: 'The model read 6 messages, 1,121 tokens, and wrote its move.',
    carries: '"name": "submit_move"',
  },
]

describe('stepping', () => {
  it('goes through the steps with Next, each with its words and what the point carries', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    for (const [index, step] of STEPS.entries()) {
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

  /** What the point carries at the step shown. */
  function carried() {
    return within(panel()).getByRole('group', { name: 'The point carries' })
  }

  /** The texts of the parts marked as added by the step (design 6.1, "New"). */
  function added() {
    return [...carried().querySelectorAll('[data-new]')].map((part) =>
      part.textContent.replace(/\s+/g, ' ').trim(),
    )
  }

  /** The rows of a block of pairs, as "name value". */
  function pairs(within_: HTMLElement) {
    const names = within(within_).getAllByRole('term')
    const values = within(within_).getAllByRole('definition')
    return names.map((name, index) => `${name.textContent} ${nth(values, index).textContent}`)
  }

  it('shows the moves so far, one full move per line, then who is to move', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    expect(
      within(carried())
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual(['1. e4 e5', '2. Nf3 d6', '3. Bc4 Bg4', '4. Nc3 g6'])
    expect(added()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(added()).toEqual(['White to move, move 5'])
  })

  it('fills the four blanks of the turn message in bold', async () => {
    renderAt('/how-it-works/position-message')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    expect([...carried().querySelectorAll('strong')].map((value) => value.textContent)).toEqual([
      'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5',
      'White',
      '5',
      'g6',
    ])
    expect(added()).toHaveLength(1)
  })

  it('builds the system message part by part, folding what came before', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/setup-instructions')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })
    expect(added()).toHaveLength(1)
    expect(nth(added(), 0)).toMatch(
      /^system message\s?You are playing a game of chess\. On each turn you are told the position\. Choose one legal move and submit it\.$/,
    )
    expect(within(carried()).getByText('83 tokens')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(within(carried()).getByText('Instructions')).toBeInTheDocument()
    expect(within(carried()).getByText('25 tokens')).toBeInTheDocument()
    expect(nth(added(), 0)).toMatch(/^You call tools by writing a tool call block/)

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(within(carried()).getByText('114 tokens')).toBeInTheDocument()
    const tools = nth([...carried().querySelectorAll<HTMLElement>('[data-new]')], 0)
    expect(
      within(tools)
        .getAllByRole('listitem')
        .map((tool) => tool.textContent),
    ).toEqual([
      'submit_move Play a move',
      'get_board See the board',
      'get_legal_moves List legal moves',
      'get_move_history See past moves',
      'get_game_state Read the game state',
      'try_move Test a move',
      'get_square_info Check a square',
    ])

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(within(carried()).getByText('system message · 628 tokens')).toBeInTheDocument()
    expect(within(carried()).getByText('turn message · 83 tokens')).toBeInTheDocument()
    expect(pairs(carried())).toEqual(['Instructions 25', 'How to ask 114', 'Seven tools 489'])
  })

  it('reads the request as a tool and its arguments', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/tools-readable')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    expect(pairs(carried())).toEqual(['Tool get_legal_moves', 'Arguments none'])
    expect(added()).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(pairs(carried())).toEqual(['Tool get_legal_moves List legal moves', 'Arguments none'])
  })

  it('grows the conversation, each message folded with its tokens', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/tools-answer')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    const four = within(carried()).getByRole('list', { name: '4 messages' })
    expect(
      within(four)
        .getAllByRole('listitem')
        .map((message) => message.hasAttribute('data-new')),
    ).toEqual([false, false, true, true])
    expect(
      within(four)
        .getAllByRole('listitem')
        .map((message) => message.lastChild?.textContent),
    ).toEqual(['628 tokens', '83 tokens', '30 tokens', '126 tokens'])
    expect(within(carried()).getByText(/<\/tool_result>/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(within(carried()).getByText('867 tokens')).toBeInTheDocument()
    expect(added()).toHaveLength(1)
    expect(nth(added(), 0)).toMatch(
      /^the model’s answer\s?Nxe5 looks strong\. Let me check it\. <tool_call> \{"name": "try_move", "arguments": \{"move": "Nxe5"\}\}$/,
    )

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    const six = within(carried()).getByRole('list', { name: '6 messages' })
    expect(within(six).getAllByRole('listitem')).toHaveLength(6)
    expect(within(carried()).getByText('1,121 tokens')).toBeInTheDocument()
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
    expect(shownStep()).toBe('1.0 A turn begins')
    expect(previous).toHaveFocus()
    await user.click(previous)
    expect(shownStep()).toBe('1.0 A turn begins')

    for (let step = 0; step < STEPS.length; step++) await user.click(next)
    expect(shownStep()).toBe('4.7 The decision')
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
    renderAt('/how-it-works/model-arrive')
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

  // Design 7.3: each card of steps 1.0 to 2.4 and 4.0 to 4.7, with a piece of its technical
  // details that comes from the facts.
  it.each([
    ['position-start', 'The position', 'Pawn · every turn starts small', /^4\. Nc3 g6$/],
    ['position-board', 'The board', 'Inside the Pawn · 1.1', /^Ply 9, White to move$/],
    ['position-fen', 'One line of text', 'Inside the Pawn · 1.2', /^KQkq$/],
    ['position-message', 'The turn message', 'Inside the Pawn · 1.3', /\{opponent_last_move\}/],
    ['setup-arrive', 'The AI setup', 'Bishop · the adviser', /^at most 8,000$/],
    ['setup-instructions', 'Instructions', 'Inside the Bishop · 2.1', /^You are playing/],
    ['setup-asking', 'How to ask for a tool', 'Inside the Bishop · 2.2', /^You call tools by/],
    ['setup-tools', 'The tools on offer', 'Inside the Bishop · 2.3', /^Available tools:/],
    [
      'setup-prompt',
      'One prompt',
      'Inside the Bishop · 2.4',
      /^system message · 2,469 characters$/,
    ],
    [
      'tools-arrive',
      'The tools',
      'Knight · it jumps out and comes back',
      /^Move accepted: Nxe5\.$/,
    ],
    [
      'tools-readable',
      'Is it readable?',
      'Inside the Knight · 4.1',
      /^Malformed tool call: the tool call block is not valid JSON\.$/,
    ],
    ['tools-which', 'Which tool?', 'Inside the Knight · 4.2', /there is no tool named best_move/],
    [
      'tools-facts',
      'Where the facts come from',
      'Inside the Knight · 4.3',
      /^No tool ever reports what a chess engine thinks \(decision record 0009\)\.$/,
    ],
    ['tools-answer', 'Ask, answer, ask again', 'Between the Queen and the Knight', /^1,121$/],
  ])(
    'opens the card of %s with its four parts and its technical details',
    async (id, title, eyebrow, detail) => {
      const user = userEvent.setup()
      renderAt(`/how-it-works/${id}`)
      await user.click(await screen.findByRole('button', { name: 'About this part' }))

      const card = screen.getByRole('dialog', { name: title })
      expect(within(card).getByText(eyebrow)).toBeInTheDocument()
      expect(
        within(card)
          .getAllByRole('heading', { level: 3 })
          .map((heading) => heading.textContent),
      ).toEqual(['Runs in', 'What it is', 'Why it exists', 'Why it is built this way'])
      const details = within(card).getByText('Technical details').closest('details')
      expect(details).not.toHaveAttribute('open')
      await user.click(within(card).getByText('Technical details'))
      expect(within(card).getAllByText(detail).length).toBeGreaterThan(0)
    },
  )

  it('lists the three tool calls and how the conversation grew, from the facts', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/tools-arrive')
    await user.click(await screen.findByRole('button', { name: 'About this part' }))
    await user.click(screen.getByText('Technical details'))
    const rows = () =>
      within(screen.getByRole('dialog'))
        .getAllByRole('row')
        .map((row) =>
          within(row)
            .queryAllByRole('cell')
            .map((cell) => cell.textContent),
        )
        .filter((cells) => cells.length > 0)

    expect(rows()).toEqual([
      [
        '1',
        'get_legal_moves',
        '{}',
        'Legal moves (35): Ba6, Bb3, Bb5+, Bd3, Bd5, Be2, Be6, Bf1, Bxf7+, Ke2, Kf1, Na4, Nb1, Nb5, Nd4, Nd5, Ne2, Ng1, Ng5, Nh4, Nxe5, O-O, Qe2, Rb1, Rf1, Rg1, a3, a4, b3, b4, d3, d4, g3, h3, h4',
      ],
      ['2', 'try_move', '{"move":"Nxe5"}', 'After Nxe5:'],
      ['3', 'submit_move', '{"move":"Nxe5"}', 'Move accepted: Nxe5.'],
    ])

    await user.click(screen.getByRole('button', { name: 'Close' }))
    for (let step = 0; step < 4; step++)
      await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'About this part' }))
    await user.click(screen.getByText('Technical details'))

    expect(rows()).toEqual([
      ['1', '2', '711', '26', 'get_legal_moves'],
      ['2', '4', '867', '34', 'try_move Nxe5'],
      ['3', '6', '1,121', '23', 'submit_move Nxe5'],
    ])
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
    renderAt('/how-it-works/tools-decision')
    await user.click(await screen.findByRole('button', { name: 'About this part' }))

    await user.keyboard('{ArrowRight}')

    expect(screen.getByRole('dialog', { name: 'Ask, answer, ask again' })).toBeInTheDocument()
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
      'Pawn: the position, steps 1.0 to 1.3',
      'Bishop: the AI setup, steps 2.0 to 2.4',
      'Queen: the model, steps 3.0 to 3.4',
      'Knight: the tools, steps 4.0 to 4.7',
    ])
    // The Pawn and the Bishop are done, three of the Queen's five steps are reached, the Knight
    // not yet.
    expect(bars.map((bar) => bar.querySelector('[data-done]')?.getAttribute('style'))).toEqual([
      'width: 100%;',
      'width: 100%;',
      'width: 60%;',
      'width: 0%;',
    ])
    expect(bars.map((bar) => bar.getAttribute('aria-current'))).toEqual([null, null, 'step', null])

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
  const ORDINALS = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh']
  const capital = (word: string) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`
  const { counts } = exampleTokens
  const { position, setup, calls, toolCalls, tried } = exampleTurn
  const tools = setup.tools.length
  const looking = setup.tools.filter(({ name }) => name !== 'submit_move').length
  const blanks = position.template.match(/\{\w+\}/g)?.length ?? 0
  const sentences = setup.instructions.split(/(?<=\.)\s+/).length
  /** The number of legal moves a tool's answer lists. */
  const listed = (result: string) => Number(/\((\d+)\)/.exec(result)?.[1])
  const legal = listed(nth(toolCalls, 0).result)
  const tested = nth(toolCalls, 1)
  const testedMove = String(Object.values(tested.arguments)[0])
  const decided = nth(toolCalls, 2)

  it.each([
    [
      'words.ts STEP_WORDS["position-start"].caption',
      STEP_WORDS['position-start'].caption,
      [`${nth(ORDINALS, position.moveNumber)} move`, `${position.sideToMove}’s`],
    ],
    [
      'words.ts UI.carries.toMove',
      UI.carries.toMove,
      [`${position.sideToMove} to move, move ${String(position.moveNumber)}`],
    ],
    [
      'words.ts STEP_WORDS["position-fen"].changed',
      STEP_WORDS['position-fen'].changed,
      [`${String(position.fen.length)} characters`],
    ],
    ['words.ts CARDS.fen.why', CARDS.fen.why, [`${String(position.fen.length)} characters`]],
    [
      'words.ts STEP_WORDS["position-message"].caption',
      STEP_WORDS['position-message'].caption,
      [`${nth(NUMBER_WORDS, blanks)} blanks`],
    ],
    [
      'words.ts STEP_WORDS["position-message"].changed',
      STEP_WORDS['position-message'].changed,
      [`${capital(nth(NUMBER_WORDS, blanks))} blanks`],
    ],
    [
      'words.ts STEP_WORDS["setup-instructions"].changed',
      STEP_WORDS['setup-instructions'].changed,
      [`${nth(NUMBER_WORDS, sentences)} sentences`],
    ],
    [
      'words.ts STEP_WORDS["setup-tools"].caption',
      STEP_WORDS['setup-tools'].caption,
      [`offers ${nth(NUMBER_WORDS, tools)}:`, `${nth(NUMBER_WORDS, looking)} to look and to test`],
    ],
    [
      'words.ts STEP_WORDS["setup-tools"].changed',
      STEP_WORDS['setup-tools'].changed,
      [`${capital(nth(NUMBER_WORDS, tools))} tools`],
    ],
    [
      'words.ts UI.carries.parts.tools',
      UI.carries.parts.tools,
      [`${capital(nth(NUMBER_WORDS, tools))} tools`],
    ],
    [
      'words.ts STEP_WORDS["setup-prompt"].changed',
      STEP_WORDS['setup-prompt'].changed,
      [
        `${capital(nth(NUMBER_WORDS, nth(calls, 0).messages.length))} messages`,
        `${grouped.format(nth(counts.calls, 0).total)} tokens`,
      ],
    ],
    [
      'words.ts STEP_WORDS["tools-readable"].changed',
      STEP_WORDS['tools-readable'].changed,
      [`${nth(toolCalls, 0).name}, with no arguments`],
    ],
    [
      'words.ts STEP_WORDS["tools-facts"].changed',
      STEP_WORDS['tools-facts'].changed,
      [`the ${String(legal)} legal moves`],
    ],
    [
      'words.ts STEP_WORDS["tools-answer"].changed',
      STEP_WORDS['tools-answer'].changed,
      [
        `from ${String(nth(calls, 0).messages.length)} messages to ${String(nth(calls, 1).messages.length)}`,
      ],
    ],
    [
      'words.ts STEP_WORDS["tools-again"].caption',
      STEP_WORDS['tools-again'].caption,
      [`the ${String(legal)} moves`, `to test one move, ${testedMove}.`],
    ],
    [
      'words.ts STEP_WORDS["tools-again"].changed',
      STEP_WORDS['tools-again'].changed,
      [
        `${String(nth(calls, 1).messages.length)} messages, ${grouped.format(nth(counts.calls, 1).total)} tokens`,
      ],
    ],
    [
      'words.ts STEP_WORDS["tools-try"].caption',
      STEP_WORDS['tools-try'].caption,
      [
        `${tested.name} plays ${testedMove}`,
        tried.inCheck ? 'Black is in check' : 'Black is not in check',
        `${String(tried.legalReplies)} legal replies`,
        `${String(listed(tested.result))} legal replies`,
      ],
    ],
    [
      'words.ts STEP_WORDS["tools-try"].changed',
      STEP_WORDS['tools-try'].changed,
      [`after ${testedMove}.`],
    ],
    [
      'words.ts STEP_WORDS["tools-decision"].caption',
      STEP_WORDS['tools-decision'].caption,
      [`${decided.name} with ${String(Object.values(decided.arguments)[0])}`],
    ],
    [
      'words.ts STEP_WORDS["tools-decision"].changed',
      STEP_WORDS['tools-decision'].changed,
      [
        `${String(nth(calls, 2).messages.length)} messages, ${grouped.format(nth(counts.calls, 2).total)} tokens`,
      ],
    ],
    [
      'words.ts CARDS.readable.how',
      CARDS.readable.how,
      [`the ${nth(ORDINALS, setup.limits.malformedCalls)} one in a turn loses the game`],
    ],
    [
      'words.ts TECHNICAL.readable.limit',
      TECHNICAL.readable.limit,
      [`${capital(nth(NUMBER_WORDS, setup.limits.malformedCalls))} unreadable requests`],
    ],
    [
      'words.ts CARDS.loop.how',
      CARDS.loop.how,
      [`at most ${String(setup.limits.modelCalls)} model calls`],
    ],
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
