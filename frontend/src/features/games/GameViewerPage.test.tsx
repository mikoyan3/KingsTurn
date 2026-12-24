import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it } from 'vitest'
import type { TurnResponse as Turn } from '@/shared/api/contract.ts'
import {
  AFTER_E4,
  AFTER_E5,
  AFTER_NF3,
  WHITE_NOTE,
  gameWithNotes,
  infrastructureEvent,
  recordedGame,
  recordedTurn,
} from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'
import { openDetails, openGame, serveGame } from './viewerTesting.tsx'

// The Game viewer's page: the Game it shows, the move list and the board, how each Agent decided,
// and the trace of a Turn. Its other parts have test files of their own (GameViewer….test.tsx).

// Load the Game viewer and the verdict's chart up front (#270): the chart sits behind its own
// `lazy()`, so preloading the feature alone left the first test that draws it transforming
// Recharts inside its `findBy…` budget, which a busy full run overran.
beforeAll(() =>
  Promise.all([import('@/features/games'), import('./components/WinningChancesGraph.tsx')]),
)

describe('Game viewer', () => {
  it('shows who played, the move list, and the final position', async () => {
    serveGame()

    openGame()
    await openDetails()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'GPT baseline vs Claude baseline' }),
    ).toBeInTheDocument()
    const moves = screen.getByRole('list', { name: 'Moves' })
    expect(
      within(moves)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['1. e4', '1… e5', '2. Nf3', '2… Forfeit'])
    expect(within(moves).getByRole('button', { name: '2… Forfeit' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent(`FEN: ${AFTER_NF3}`)
  })

  it('downloads the Game as PGN', async () => {
    serveGame()

    openGame()
    await openDetails()

    const link = await screen.findByRole('link', { name: 'Download PGN' })
    expect(link).toHaveAttribute('href', `/api/games/${recordedGame.id}/pgn`)
    expect(link).toHaveAttribute('download')
  })

  it('steps through the Game with the arrow keys, showing each move and its ghost arrows', async () => {
    serveGame()
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    const board = await screen.findByRole('figure', { name: 'Board' })

    await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}') // one more than needed

    expect(board).toHaveTextContent(`FEN: ${AFTER_E4}`)
    expect(board).toHaveTextContent('Last move: e2 to e4.')
    expect(board).toHaveTextContent('Illegal move attempts: e1 to e3.')
    expect(screen.getByRole('button', { name: '1. e4' })).toHaveAttribute('aria-current', 'true')

    expect(screen.getByText('Showing move 1. e4')).toHaveAttribute('aria-live', 'polite')

    await user.keyboard('{ArrowRight}')

    expect(screen.getByText('Showing move 1… e5')).toBeInTheDocument()
    expect(board).toHaveTextContent(`FEN: ${AFTER_E5}`)
    expect(board).toHaveTextContent('Illegal move attempts: e7 to e4.')
  })

  it('selects a move by clicking it', async () => {
    serveGame()
    const user = userEvent.setup()
    openGame()
    await openDetails(user)

    await user.click(await screen.findByRole('button', { name: '1… e5' }))

    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent(`FEN: ${AFTER_E5}`)
  })
  /** The value shown next to `term` in the Turn statistics. */
  function statistic(term: string): string | null {
    const stats = screen.getByRole('region', { name: 'Turn statistics' })
    const label = within(stats)
      .getAllByRole('term')
      .find((dt) => dt.textContent === term)
    return label?.nextElementSibling?.textContent ?? null
  }

  it('shows what the Model said above its steps, each step in plain words', async () => {
    const calls = recordedTurn(0).model_calls
    const spoken: Turn = {
      ...recordedTurn(0),
      model_calls: [
        { ...nth(calls, 0), reasoning_text: 'The king looks safe on e3.' },
        { ...nth(calls, 1), reply_text: 'Then e4, taking the centre.' },
      ],
    }
    serveGame({ ...recordedGame, turns: [spoken, ...recordedGame.turns.slice(1)] })
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    await user.click(await screen.findByRole('button', { name: '1. e4' }))

    const decided = screen.getByRole('region', { name: 'How GPT baseline (White) decided' })
    const parts = within(decided)
      .getAllByRole('heading')
      .map((heading) => heading.textContent)
    expect(parts).toEqual(['Reasoning', 'Message'])
    expect(within(decided).getByText('The king looks safe on e3.')).toBeInTheDocument()
    expect(within(decided).getByText('Then e4, taking the centre.')).toBeInTheDocument()
    expect(
      within(within(decided).getByRole('list', { name: 'Steps' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Tried Ke3The king cannot move there.', 'Played e4'])
  })

  it('labels the reply text "Explanation" only for an Agent whose Harness asks for one', async () => {
    const [white, black] = [recordedTurn(0), recordedTurn(1)]
    const silenced = (turn: Turn): Turn => ({
      ...turn,
      model_calls: turn.model_calls.map((call) => ({
        ...call,
        reasoning_text: null,
        reply_text: null,
      })),
    })
    const spoken = (turn: Turn, text: string): Turn => {
      const quiet = silenced(turn)
      return {
        ...quiet,
        model_calls: quiet.model_calls.map((call, index) =>
          index === quiet.model_calls.length - 1 ? { ...call, reply_text: text } : call,
        ),
      }
    }
    serveGame({
      ...recordedGame,
      white_agent: { ...recordedGame.white_agent, explanation_sentence_version: 1 },
      turns: [
        spoken(white, 'e4 takes the centre.'),
        spoken(black, 'e5 answers in kind.'),
        ...recordedGame.turns.slice(2),
      ],
    })
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    const headings = (name: string) =>
      within(screen.getByRole('region', { name }))
        .getAllByRole('heading')
        .map((heading) => heading.textContent)

    await user.click(await screen.findByRole('button', { name: '1. e4' }))
    expect(headings('How GPT baseline (White) decided')).toEqual(['Explanation'])

    await user.click(screen.getByRole('button', { name: '1… e5' }))
    expect(headings('How Claude baseline (Black) decided')[0]).toBe('Message')
  })

  it('shows only the steps of a Turn whose Model said nothing, with no empty box', async () => {
    serveGame()
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    await user.click(await screen.findByRole('button', { name: '1. e4' }))

    const decided = screen.getByRole('region', { name: 'How GPT baseline (White) decided' })
    expect(within(decided).queryAllByRole('heading')).toEqual([])
    expect(within(decided).getByRole('list', { name: 'Steps' })).toBeInTheDocument()
  })

  it('keeps the raw trace and the statistics behind "Technical details"', async () => {
    serveGame()
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    await user.click(await screen.findByRole('button', { name: '1. e4' }))
    expect(screen.queryByRole('region', { name: 'Turn trace' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Technical details/ }))

    expect(screen.getByRole('region', { name: 'Turn trace' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Turn statistics' })).toBeInTheDocument()
  })

  it('shows the trace of the selected Turn, each call expandable to its raw request and response', async () => {
    serveGame()
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    await user.click(await screen.findByRole('button', { name: '1. e4' }))
    await user.click(screen.getByRole('button', { name: /^Technical details/ }))
    const trace = screen.getByRole('region', { name: 'Turn trace' })

    expect(within(trace).getByText(recordedTurn(0).turn_message)).toBeInTheDocument()
    const timeline = within(trace).getByRole('list', { name: 'Timeline' })
    expect(
      within(timeline)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([
      'Model call 1 · 1,200 in · 80 out · 900 ms',
      'submit_move Ke3 · Illegal move (piece cannot move there)',
      'Model call 2 · 1,200 in · 80 out · 1,100 ms',
      'submit_move e4 · Valid',
    ])
    expect(within(trace).queryByText('{"request": 2}')).not.toBeInTheDocument()

    await user.click(within(timeline).getByRole('button', { name: /^Model call 2/ }))

    expect(within(trace).getByText('{"request": 2}')).toBeInTheDocument()
    expect(within(trace).getByText('{"response": 2}')).toBeInTheDocument()

    await user.click(within(timeline).getByRole('button', { name: /^submit_move Ke3/ }))

    expect(within(trace).getByText('Illegal move: the king cannot move there.')).toBeInTheDocument()
  })

  it('shows the Note a Turn wrote, marked when cut, and the Note the next Turn received', async () => {
    serveGame(gameWithNotes)
    const user = userEvent.setup()
    openGame(gameWithNotes.id)
    await openDetails(user)

    await user.click(await screen.findByRole('button', { name: '1. e4' }))
    await user.click(screen.getByRole('button', { name: /^Technical details/ }))
    const written = within(screen.getByRole('region', { name: 'Turn trace' })).getByRole('region', {
      name: 'Note written',
    })
    expect(written).toHaveTextContent(WHITE_NOTE)
    // The limit is the Harness version's Turn budget, which arrives with the Experiments.
    expect(await within(written).findByText('Cut to 500 characters')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Note received' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '1… e5' }))
    expect(screen.queryByRole('region', { name: 'Note written' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Note received' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '2. Nf3' }))
    const received = screen.getByRole('region', { name: 'Note received' })
    expect(received).toHaveTextContent(WHITE_NOTE)
    expect(screen.queryByRole('region', { name: 'Note written' })).not.toBeInTheDocument()
  })

  it('shows the Turn statistics against the Turn budget', async () => {
    serveGame()
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    await user.click(await screen.findByRole('button', { name: '1. e4' }))
    await user.click(screen.getByRole('button', { name: /^Technical details/ }))

    await screen.findByText('2 / 6') // the Turn budget arrives with the Experiments
    expect(statistic('Tokens in / out')).toBe('2,400 / 160')
    expect(statistic('Reasoning tokens')).toBe('80')
    expect(statistic('Latency')).toBe('2,000 ms')
    expect(statistic('Cost')).toBe('$0.0025')
    expect(statistic('Model calls')).toBe('2 / 6')
    expect(statistic('Illegal tries')).toBe('1 / 3')
    expect(statistic('Malformed tool calls')).toBe('0 / 2')
  })
  it('reaches every move and every trace entry with the keyboard, and never the board', async () => {
    serveGame()
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    await screen.findByRole('button', { name: '2… Forfeit' })
    // The board is a picture: react-chessboard's focusable pieces sit in an inert subtree, which
    // browsers skip when tabbing (jsdom does not implement `inert`, so this is checked directly).
    const board = screen.getByRole('figure', { name: 'Board' })
    const inert = board.querySelector('[inert]')
    expect(inert).not.toBeNull()
    for (const piece of board.querySelectorAll('[tabindex]')) {
      if (!(piece instanceof HTMLElement)) throw new Error('A focusable square is not HTML')
      expect(inert).toContainElement(piece)
    }
    const tabTo = async (name: RegExp) => {
      for (let i = 0; i < 100 && !document.activeElement?.textContent.match(name); i += 1) {
        await user.tab()
      }
      return document.activeElement
    }

    expect(await tabTo(/^1\. e4$/)).toHaveAccessibleName('1. e4')
    await user.keyboard('{Enter}')
    expect(await tabTo(/^Technical details/)).toHaveAttribute('aria-expanded', 'false')
    await user.keyboard('{Enter}')
    const modelCall = await tabTo(/^Model call 1/)
    expect(modelCall).toHaveAttribute('aria-expanded', 'false')

    await user.keyboard('{Enter}')

    expect(modelCall).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('{"request": 1}')).toBeInTheDocument()
  })
  it('lists every Infrastructure event, also those of a model call that failed', async () => {
    // Model call 1 answered; model call 2 failed after one transient failure, aborting the Turn.
    // A failed call has no model call record, but its transient failures carry its sequence.
    const aborted: Turn = {
      ...recordedTurn(0),
      outcome: 'aborted',
      move_uci: null,
      move_san: null,
      tool_calls: [nth(recordedTurn(0).tool_calls, 0)],
      model_calls: recordedTurn(0).model_calls.slice(0, 1),
      infrastructure_events: [
        infrastructureEvent({
          sequence: 1,
          model_call_sequence: 2,
          kind: 'transient_failure',
          message: 'HTTP 429: rate limited',
          status_code: 429,
          raw_response: '{"error": "rate limited"}',
        }),
        infrastructureEvent({
          sequence: 2,
          model_call_sequence: null,
          kind: 'provider_unavailable',
          message: 'Provider unavailable after retries',
          latency_ms: 30_000,
          raw_request: '{"request": "retry"}',
        }),
      ],
    }
    serveGame({ ...recordedGame, status: 'aborted', turns: [aborted] })
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    await user.click(await screen.findByRole('button', { name: /^Technical details/ }))
    const timeline = screen.getByRole('list', { name: 'Timeline' })

    expect(
      within(timeline)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([
      'Model call 1 · 1,200 in · 80 out · 900 ms',
      'submit_move Ke3 · Illegal move (piece cannot move there)',
      'Infrastructure event · transient failure',
      'Infrastructure event · provider unavailable',
    ])

    await user.click(within(timeline).getByRole('button', { name: /transient failure/ }))

    expect(screen.getByText('{"error": "rate limited"}')).toBeInTheDocument()
  })

  it('says so when there is no Game with this ID', async () => {
    server.use(
      http.get(`/api/games/${recordedGame.id}`, () =>
        problem(404, 'no_such_game', 'No Game has this id.'),
      ),
    )

    openGame()

    expect(
      await screen.findByText(
        'Could not load the game: There is no game with this ID. Check the link.',
      ),
    ).toBeInTheDocument()
  })

  it('refuses a Game that breaks the API contract, naming the field that is wrong', async () => {
    // A status the API contract does not have: the viewer must not guess how to show it.
    server.use(
      http.get(`/api/games/${recordedGame.id}`, () =>
        HttpResponse.json({ ...recordedGame, status: 'paused' }),
      ),
    )

    openGame()

    const message = await screen.findByText(/^Could not load the game: /)
    expect(message).toHaveTextContent(
      `Could not load the game: The API's response to GET /api/games/${recordedGame.id} breaks the API contract (status: `,
    )
    expect(message.textContent).toMatch(/\(status: .*"queued".*\)\.$/)
    expect(screen.queryByRole('list', { name: 'Moves' })).not.toBeInTheDocument()
  })
})
