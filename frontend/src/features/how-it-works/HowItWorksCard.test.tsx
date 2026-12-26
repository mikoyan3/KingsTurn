// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The "How it works" page's explanation cards (design 7, #293 to #295): how one opens and closes,
// and what each holds, rendered through the whole App at an address, in the text-only layout.
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it } from 'vitest'
import { nth } from '@/shared/lib/nth.ts'
import { pairs, renderAt, shownStep, tableRows } from './testHelpers.tsx'

beforeAll(() => import('.'))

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
    ['rules-arrive', 'The rules and the record', 'Rook · a castle gate', /"name": "submit_move"/],
    ['rules-legal', 'Is it legal?', 'Inside the Rook · 5.1', /^f3e5$/],
    ['rules-refused', 'If it is not legal', 'Inside the Rook · 5.2', /^leaves_king_in_check$/],
    ['rules-moves', 'The piece moves', 'Inside the Rook · 5.3', /^Game over: no$/],
    ['rules-recorded', 'Everything is recorded', 'Inside the Rook · 5.4', /^3, all readable$/],
    ['referee-asleep', 'The referee', 'King · it wakes when the game is over', /^1,000,000$/],
    ['referee-positions', 'Every position is checked', 'Inside the King · 6.1', /^d4 \(\+0\.31\)$/],
    [
      'referee-costs',
      'What each move cost',
      'Inside the King · 6.2',
      /^Inaccuracy from 0\.10, mistake from 0\.20, blunder from 0\.30\.$/,
    ],
    [
      'referee-accuracy',
      'Accuracy, which no player hears',
      'Inside the King · 6.3',
      /^9\.7 and 168\.8$/,
    ],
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
    const rows = () => tableRows(screen.getByRole('dialog'))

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

  /** Opens the technical details of the card of the step at `id`, and returns the card. */
  async function technicalAt(id: string) {
    const user = userEvent.setup()
    renderAt(`/how-it-works/${id}`)
    await user.click(await screen.findByRole('button', { name: 'About this part' }))
    await user.click(screen.getByText('Technical details'))
    return screen.getByRole('dialog')
  }

  it('says how the rules read the move, and what a refused one is answered', async () => {
    const legal = await technicalAt('rules-legal')
    expect(pairs(legal)).toEqual([
      'Written as Nxe5',
      'As coordinates f3e5',
      'Capture sign right',
      'Check sign none needed',
    ])
    cleanup()

    const refused = await technicalAt('rules-refused')
    expect(
      within(refused).getByText('rn1qkbnr/ppp2B1p/3p2p1/4N3/4P3/2N5/PPPP1PPP/R1BbK2R b KQkq - 0 6'),
    ).toBeInTheDocument()
    expect(within(refused).getByText(/"move": "Kxf7"/)).toBeInTheDocument()
    expect(within(refused).getByText('The only legal move there is Ke7.')).toBeInTheDocument()
  })

  it('shows the record of the turn, and the board after the move', async () => {
    const recorded = await technicalAt('rules-recorded')
    expect(pairs(recorded)).toEqual([
      'Ply 9',
      'Side White',
      'Outcome move',
      'Move Nxe5, f3e5',
      'Model calls 3',
      'Tool calls 3, all readable',
      'Illegal tries 0',
    ])
    cleanup()

    const moves = await technicalAt('rules-moves')
    expect(within(moves).getByText('5. Nxe5')).toBeInTheDocument()
    expect(
      within(moves).getByText(
        'rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P1b1/2N5/PPPP1PPP/R1BQK2R b KQkq - 0 5',
      ),
    ).toBeInTheDocument()
  })

  it('shows the referee’s settings and every judgement in the King’s technical details', async () => {
    const referee = await technicalAt('referee-asleep')
    expect(pairs(referee)).toEqual([
      'Engine Stockfish 15.1',
      'Positions searched 1,000,000',
      'Memory 64 MB',
      'Threads 1',
      'Best lines 2',
    ])
    expect(
      within(referee)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Move', 'Evaluation before', 'Best move', 'Second best', 'Cost', 'Class'])
    expect(nth(tableRows(referee), 9)).toEqual([
      '5... Bxd1',
      '+1.73',
      'dxe5',
      'Be6 (+1.92)',
      '0.69',
      '?? blunder',
    ])
    expect(tableRows(referee)).toHaveLength(13)
    cleanup()

    const positions = await technicalAt('referee-positions')
    expect(nth(tableRows(positions), 10)).toEqual([
      '6. Bxf7+',
      'mate in 2',
      'Bxf7+',
      'Nxf7 (−2.67)',
    ])
    expect(nth(tableRows(positions), 11)).toEqual(['6... Ke7', 'mate in 1', 'Ke7', 'none'])
    cleanup()

    const costs = await technicalAt('referee-costs')
    expect(
      within(costs)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Move', 'Chances before', 'Chances after', 'Cost', 'Class', 'Accuracy'])
    expect(nth(tableRows(costs), 0)).toEqual(['1. e4', '+0.07', '+0.05', '0.01', '★ best', '97.8'])
    expect(nth(tableRows(costs), 9)).toEqual([
      '5... Bxd1',
      '−0.31',
      '−1.00',
      '0.69',
      '?? blunder',
      '20.7',
    ])
    cleanup()

    const accuracy = await technicalAt('referee-accuracy')
    expect(pairs(accuracy)).toEqual([
      'White 96.7',
      'Black 76.8',
      'Average centipawn loss 9.7 and 168.8',
      'Engine Stockfish 15.1',
      'Settings 1,000,000 positions, 64 MB, 1 thread, 2 best lines',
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
    renderAt('/how-it-works/referee-accuracy')
    await user.click(await screen.findByRole('button', { name: 'About this part' }))

    await user.keyboard('{ArrowRight}')

    expect(
      screen.getByRole('dialog', { name: 'Accuracy, which no player hears' }),
    ).toBeInTheDocument()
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

  // The two cards that no step has as its own (design 4.1, 7.2): the text-only layout has no picture
  // to click, so this is the way in without a pointer.
  it('about the point opens by keyboard from "The point carries", and gives the focus back', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-tokens')
    const carries = await screen.findByRole('button', { name: 'The point carries' })

    carries.focus()
    await user.keyboard('{Enter}')
    const card = screen.getByRole('dialog', { name: 'One decision' })
    expect(within(card).getByRole('button', { name: 'Close' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(carries).toHaveFocus()
  })

  it('about a channel opens by keyboard from the point’s, and gives the focus back', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-tokens')
    const carries = await screen.findByRole('button', { name: 'The point carries' })
    await user.click(carries)

    screen.getByRole('button', { name: 'A channel' }).focus()
    await user.keyboard('{Enter}')
    const card = screen.getByRole('dialog', { name: 'A channel' })
    expect(within(card).getByRole('button', { name: 'Close' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(carries).toHaveFocus()
  })

  it('leads to the channel’s only from the point’s', async () => {
    const user = userEvent.setup()
    renderAt('/how-it-works/model-tokens')

    await user.click(await screen.findByRole('button', { name: 'About this part' }))

    const card = screen.getByRole('dialog', { name: 'Cut into tokens' })
    expect(within(card).queryByRole('button', { name: 'A channel' })).not.toBeInTheDocument()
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
