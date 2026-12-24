// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The "How it works" page in words, step by step (design 4, 6 and 19.1, #293 to #295), rendered
// through the whole App at an address. jsdom draws no WebGL, so the page is in its text-only layout:
// these tests read the words.
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { setPrefersReducedMotion } from '@/test/matchMedia.ts'
import { nth } from '@/shared/lib/nth.ts'
import { EXPECTED_STEPS } from './expectedSteps.ts'
import { pairs, panel, renderAt, shownStep, tableRows } from './testHelpers.tsx'

// The App loads the page on demand: load it once up front, so no test spends its `findBy…` budget
// transforming it.
beforeAll(() => import('.'))

describe('stepping', () => {
  it('goes through the steps with Next, each with its words and what the point carries', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    for (const [index, step] of EXPECTED_STEPS.entries()) {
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
    const tools = nth([...carried().querySelectorAll('[data-new]')], 0)
    if (!(tools instanceof HTMLElement)) throw new Error('The added part is not an HTML element')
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

  it('hands the move to the rules, which accept it, play it and record the turn', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/rules-arrive')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })
    expect(pairs(carried())).toEqual(['Tool submit_move Play a move', 'Move Nxe5'])
    expect(added()).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(added()).toHaveLength(1)
    expect(nth(added(), 0)).toMatch(/^the tool’s answer\s?Move accepted: Nxe5\.$/)
    expect(
      within(carried()).getByText('The turn ends here, so the model never reads this.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(within(carried()).getByText('An example from Black’s 6th move')).toBeInTheDocument()
    expect(pairs(carried())).toEqual(['Tool submit_move', 'Move Kxf7'])
    expect(
      within(carried()).getByText(
        'Illegal move: Kxf7 is not a legal move: it would leave your king in check.',
      ),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(
      within(carried())
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual(['1. e4 e5', '2. Nf3 d6', '3. Bc4 Bg4', '4. Nc3 g6', '5. Nxe5'])
    expect(added()).toEqual(['5. Nxe5'])

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(pairs(carried())).toEqual([
      'Move 5. Nxe5 (f3e5)',
      'Model calls 3',
      'Tool calls get_legal_moves, try_move, submit_move',
      'Illegal tries 0',
      'Unreadable requests 0',
    ])
    expect(added()).toHaveLength(1)
  })

  /** The lines of moves the point carries. */
  function moveLines() {
    return within(carried())
      .getAllByRole('listitem')
      .map((line) => line.textContent)
  }

  it('shows the end of the game at once with reduced motion', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/rules-recorded')
    await user.click(await screen.findByRole('button', { name: 'Next' }))

    expect(moveLines()).toEqual(['5. Nxe5 Bxd1', '6. Bxf7+ Ke7', '7. Nd5#'])
    expect(within(carried()).getByText('1-0, checkmate')).toBeInTheDocument()
  })

  it('lets the moves after Nxe5 appear one after another when the system allows motion', async () => {
    setPrefersReducedMotion(false)
    renderAt('/how-it-works/rules-recorded')
    const next = await screen.findByRole('button', { name: 'Next' })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const elapse = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

    // fireEvent, not userEvent: userEvent waits on timers that only pass when the test says so.
    fireEvent.click(next)
    expect(moveLines()).toEqual(['5. Nxe5'])

    await elapse(700)
    expect(moveLines()).toEqual(['5. Nxe5 Bxd1'])
    await elapse(700)
    expect(moveLines()).toEqual(['5. Nxe5 Bxd1', '6. Bxf7+'])
    await elapse(700)
    expect(moveLines()).toEqual(['5. Nxe5 Bxd1', '6. Bxf7+ Ke7'])
    await elapse(700)
    expect(moveLines()).toEqual(['5. Nxe5 Bxd1', '6. Bxf7+ Ke7', '7. Nd5#'])
    expect(within(carried()).queryByText('1-0, checkmate')).not.toBeInTheDocument()
    await elapse(700)
    expect(within(carried()).getByText('1-0, checkmate')).toBeInTheDocument()
  })

  it('shows the referee’s evaluation of every position from White’s side', async () => {
    renderAt('/how-it-works/referee-positions')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    expect(
      within(carried())
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Move', 'Evaluation before', 'Best move'])
    expect(tableRows(carried())).toEqual([
      ['1. e4', '+0.36', 'e4'],
      ['1... e5', '+0.28', 'c6'],
      ['2. Nf3', '+0.27', 'Nf3'],
      ['2... d6', '+0.39', 'Nc6'],
      ['3. Bc4', '+0.63', 'd4'],
      ['3... Bg4', '+0.43', 'Be7'],
      ['4. Nc3', '+0.82', 'd4'],
      ['4... g6', '+0.42', 'Nc6'],
      ['5. Nxe5', '+1.65', 'Nxe5'],
      ['5... Bxd1', '+1.73', 'dxe5'],
      ['6. Bxf7+', 'mate in 2', 'Bxf7+'],
      ['6... Ke7', 'mate in 1', 'Ke7'],
      ['7. Nd5#', 'mate in 1', 'Nd5#'],
    ])
  })

  it('shows what each move cost, and its class by symbol, word and colour', async () => {
    renderAt('/how-it-works/referee-costs')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    expect(
      within(carried())
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Move', 'Cost', 'Class'])
    expect(tableRows(carried())).toEqual([
      ['1. e4', '0.01', '★ best'],
      ['1... e5', '0.00', 'good'],
      ['2. Nf3', '0.00', '★ best'],
      ['2... d6', '0.04', 'good'],
      ['3. Bc4', '0.04', 'good'],
      ['3... Bg4', '0.07', 'good'],
      ['4. Nc3', '0.07', 'good'],
      ['4... g6', '0.22', '? mistake'],
      ['5. Nxe5', '0.00', '★ best'],
      ['5... Bxd1', '0.69', '?? blunder'],
      ['6. Bxf7+', '0.00', '!! great'],
      ['6... Ke7', '0.00', '★ best'],
      ['7. Nd5#', '0.00', '!! great'],
    ])
    // jsdom computes no custom property, so the badge's own style names the class's colours.
    expect(within(carried()).getByText('?? blunder')).toHaveAttribute(
      'style',
      'background-color: var(--move-blunder); color: var(--on-move-blunder);',
    )
  })

  it('ends with each side’s accuracy and who judged it', async () => {
    renderAt('/how-it-works/referee-accuracy')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })

    expect(pairs(carried())).toEqual(['White 96.7', 'Black 76.8'])
    expect(added()).toHaveLength(1)
    expect(
      within(carried()).getByText('Judged by Stockfish 15.1, one million positions each'),
    ).toBeInTheDocument()
  })

  it('starts each step at the panel’s top, also after it was scrolled', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-arrive')
    await screen.findByRole('heading', { level: 1, name: 'How it works' })
    // In a short window everything above the note scrolls (design 4.1); jsdom lays nothing out,
    // but it keeps where a part was scrolled to.
    const above = carried().parentElement
    if (above === null) throw new Error('The carried block stands on its own')
    above.scrollTop = 40
    carried().scrollTop = 30

    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(above.scrollTop).toBe(0)
    expect(carried().scrollTop).toBe(0)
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

    for (let step = 0; step < EXPECTED_STEPS.length; step++) await user.click(next)
    expect(shownStep()).toBe('6.3 Accuracy, which no player hears')
    expect(next).toHaveAttribute('aria-disabled', 'true')
    expect(next).toHaveFocus()
  })
})
