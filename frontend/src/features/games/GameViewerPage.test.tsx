import { defaultScheduler, notifyManager, QueryClient } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import type { GameResponse as Game, TurnResponse as Turn } from '@/shared/api/contract.ts'
import { GAME_POLL_INTERVAL_MS } from './api/games.ts'
import {
  latestEvaluationSet,
  olderEvaluationSet,
  type EvaluationSet,
} from '@/test/fixtures/evaluation.ts'
import {
  AFTER_E4,
  AFTER_E5,
  AFTER_NF3,
  WHITE_NOTE,
  gameWithNotes,
  infrastructureEvent,
  recordedGame,
  recordedTurn,
  toolCall,
} from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { nth } from '@/test/nth.ts'
import { recordRequests, server } from '@/test/server.ts'

// The App loads the Game viewer on demand (issue #129). Load it once up front, so the first test's
// `findBy…` waits are not spent transforming Recharts and react-chessboard under a busy test run.
// Load the Game viewer and the verdict's chart up front (#270): the chart sits behind its own
// `lazy()`, so preloading the feature alone left the first test that draws it transforming
// Recharts inside its `findBy…` budget, which a busy full run overran.
beforeAll(() =>
  Promise.all([import('@/features/games'), import('./components/WinningChancesGraph.tsx')]),
)

/**
 * Serves `game` as `GET /api/games/{id}` and `evaluations` (none by default) as its Evaluations.
 * The rest of the API is the default one (`@/test/server.ts`): healthy, with an idle queue and the
 * recorded Game's Experiment.
 */
function serveGame(game: Game = recordedGame, evaluations: EvaluationSet[] = []) {
  server.use(
    http.get(`/api/games/${game.id}`, () => HttpResponse.json(game)),
    http.get(`/api/games/${game.id}/evaluations`, () => HttpResponse.json(evaluations)),
  )
}

function openGame(gameId = recordedGame.id) {
  window.history.pushState({}, '', `/games/${gameId}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
  return queryClient
}

/** Opens the drawer that holds the move list, the Referee's details, the Turn trace and the PGN. */
async function openDetails(user = userEvent.setup()) {
  await user.click(await screen.findByRole('button', { name: 'Moves and details' }))
}

/** Opens the drawer and its closed "Game summary", and returns the summary. */
async function openSummary(user = userEvent.setup()) {
  await openDetails(user)
  await user.click(screen.getByRole('button', { name: 'Game summary' }))
  return screen.getByRole('region', { name: 'Game summary' })
}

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
    const said = (turn: Turn): Turn => ({
      ...turn,
      model_calls: turn.model_calls.map((call) => ({
        ...call,
        reasoning_text: null,
        reply_text: null,
      })),
    })
    const spoken = (turn: Turn, text: string): Turn => {
      const quiet = said(turn)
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
    for (const piece of board.querySelectorAll<HTMLElement>('[tabindex]'))
      expect(inert).toContainElement(piece)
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
        'Could not load the game: There is no Game with this ID. Check the link.',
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

describe('Game viewer with the Referee Evaluations', () => {
  it('marks each judged move with its class symbol, named for screen readers', async () => {
    serveGame(recordedGame, [olderEvaluationSet, latestEvaluationSet])

    openGame()
    await openDetails()

    const moves = await screen.findByRole('list', { name: 'Moves' })
    await within(moves).findByRole('button', { name: '1. e4 Best move' })
    // The latest set is shown: it calls e5 a Mistake (the older one an Inaccuracy).
    const buttons = ['1. e4 Best move', '1… e5 Mistake', '2. Nf3 Great move', '2… Forfeit'].map(
      (name) => within(moves).getByRole('button', { name }),
    )
    // The symbols are what is seen; the names are hidden from sight.
    expect(
      buttons.map((button) => button.querySelector('[aria-hidden="true"]')?.textContent),
    ).toEqual(['★', '?', '!!', undefined])
  })

  it('selects a move by clicking its point on the Winning-chances graph', async () => {
    serveGame(recordedGame, [latestEvaluationSet])
    const user = userEvent.setup()
    openGame()

    const graph = await screen.findByRole('figure', { name: /winning chances for White/ })
    // One point per judged move, from White's view: after e5 Black stands at −0.30, White +0.30.
    expect(
      within(graph)
        .getAllByRole('button')
        .map((point) => point.getAttribute('aria-label')),
    ).toEqual(['1. e4: White +0.05', '1… e5: White +0.30, turning point', '2. Nf3: White +0.30'])

    await user.click(within(graph).getByRole('button', { name: /^1… e5/ }))

    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent(`FEN: ${AFTER_E5}`)
    // The graph is one Tab stop: the selected point.
    expect(
      within(graph)
        .getAllByRole('button')
        .filter((point) => point.getAttribute('tabindex') === '0')
        .map((point) => point.getAttribute('aria-label')),
    ).toEqual(['1… e5: White +0.30, turning point'])
    await openDetails(user)
    expect(screen.getByRole('button', { name: '1… e5 Mistake' })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  it("draws the Referee's best move as an arrow only when it is switched on", async () => {
    serveGame(recordedGame, [latestEvaluationSet])
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    await user.click(await screen.findByRole('button', { name: '1… e5 Mistake' }))
    const board = screen.getByRole('figure', { name: 'Board' })
    const toggle = screen.getByRole('switch', { name: 'Show the best move' })

    expect(toggle).not.toBeChecked()
    expect(board).not.toHaveTextContent('Referee best move')

    await user.click(toggle)

    // The move the Referee preferred where Black played e5.
    expect(board).toHaveTextContent('Referee best move: c7 to c5.')

    await user.click(screen.getByRole('button', { name: '2… Forfeit' }))

    expect(board).not.toHaveTextContent('Referee best move') // a Forfeit has no judged move
  })

  it('sums the Game up: its result, how it ended and the totals of each Agent', async () => {
    serveGame(recordedGame, [latestEvaluationSet])
    openGame()

    const summary = await openSummary()
    expect(within(summary).getByText('1-0')).toBeInTheDocument()
    expect(within(summary).getByText('Forfeit: illegal move limit')).toBeInTheDocument()
    const table = await within(summary).findByRole('table', { name: 'Move quality by agent' })
    expect(
      within(table)
        .getAllByRole('row')
        .map((row) => [...row.children].map((cell) => cell.textContent)),
    ).toEqual([
      ['', 'GPT baseline (White)', 'Claude baseline (Black)'],
      ['Accuracy', '100.0', '41.5'],
      ['Avg centipawn loss', '0', '120'],
      // Each class shows its symbol, hidden from screen readers, and its name.
      ['!! Great move', '1', '0'],
      ['★ Best move', '1', '0'],
      ['?! Inaccuracy', '0', '0'],
      ['? Mistake', '0', '1'],
      ['?? Blunder', '0', '0'],
      ['Illegal tries', '1', '3'],
    ])
  })

  it('sums up a Game the Referee has not judged with its result alone', async () => {
    serveGame(recordedGame, [])
    openGame()

    const summary = await openSummary()
    expect(within(summary).getByText('1-0')).toBeInTheDocument()
    expect(
      within(summary).getByText('The referee has not reviewed this game yet.'),
    ).toBeInTheDocument()
    expect(within(summary).queryByRole('table')).not.toBeInTheDocument()
  })

  it('says so when the Evaluation sets could not be loaded, not that the Game is unjudged', async () => {
    server.use(
      http.get(`/api/games/${recordedGame.id}`, () => HttpResponse.json(recordedGame)),
      http.get(`/api/games/${recordedGame.id}/evaluations`, () =>
        problem(500, 'internal_error', 'Unexpected error'),
      ),
    )
    openGame()

    const summary = await openSummary()
    expect(await within(summary).findByRole('alert')).toHaveTextContent(
      "The referee's evaluation sets could not be loaded: Something went wrong on the server.",
    )
    expect(
      within(summary).queryByText('The referee has not reviewed this game yet.'),
    ).not.toBeInTheDocument()
  })

  it('does not ask for the Evaluations of an aborted Game, which is never evaluated', async () => {
    serveGame({
      ...recordedGame,
      status: 'aborted',
      result: null,
      termination: null,
    })
    const requests = recordRequests()
    openGame()

    await openSummary()

    expect(requests).toContain(`GET /api/games/${recordedGame.id}`)
    expect(requests).not.toContain(`GET /api/games/${recordedGame.id}/evaluations`)
  })

  it('shows the newest Evaluation set and lets an older one be chosen', async () => {
    serveGame(recordedGame, [olderEvaluationSet, latestEvaluationSet])
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    const picker = await screen.findByRole('combobox', { name: 'Evaluation set' })

    expect(
      within(picker)
        .getAllByRole('option')
        .map((option) => option.textContent.replace(/^\S+ \S+ · /, '')),
    ).toEqual(['Stockfish 15.1 · 1,000,000 nodes', 'Stockfish 15.1 · 20,000 nodes'])
    expect(screen.getByRole('button', { name: '1… e5 Mistake' })).toBeInTheDocument()

    await user.selectOptions(picker, olderEvaluationSet.id)

    expect(screen.getByRole('button', { name: '1… e5 Inaccuracy' })).toBeInTheDocument()
  })
})

describe('Game viewer polling', () => {
  /**
   * Only the polling interval runs on fake time; promises, React and TanStack's notifications keep
   * real timers, so the screen is awaited with `findBy…` after each poll.
   */
  function fakePollingClock() {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
  }

  /** Lets `polls` polling intervals pass. */
  async function poll(polls = 1) {
    await act(() => vi.advanceTimersByTimeAsync(GAME_POLL_INTERVAL_MS * polls))
  }

  /** The recorded Game as it looked while running, after its first `turns` Turns. */
  function runningAfter(turns: number): Game {
    return {
      ...recordedGame,
      status: 'running',
      result: null,
      termination: null,
      forfeit_reason: null,
      pgn: null,
      finished_at: null,
      cost_usd: null,
      turns: recordedGame.turns.slice(0, turns),
    }
  }

  /**
   * Serves `GET /api/games/{id}` as `snapshots` in turn, then the last; a number is an HTTP error
   * status instead of a Game. The Game has no Evaluations. Returns how many times it was asked.
   */
  function serveSnapshots(...snapshots: (Game | number)[]) {
    let served = 0
    server.use(
      http.get(`/api/games/${recordedGame.id}`, () => {
        const snapshot = nth(snapshots, Math.min(served, snapshots.length - 1))
        served += 1
        return typeof snapshot === 'number'
          ? new HttpResponse(null, { status: snapshot })
          : HttpResponse.json(snapshot)
      }),
      http.get(`/api/games/${recordedGame.id}/evaluations`, () => HttpResponse.json([])),
    )
    return () => served
  }

  it('re-fetches a running Game every poll interval, following its newest move', async () => {
    fakePollingClock()
    const gameRequests = serveSnapshots(runningAfter(2), runningAfter(3))
    openGame()
    await openDetails()
    const main = screen.getByRole('main')

    expect(
      await within(main).findByRole('status', { name: 'Move 2, thinking' }),
    ).toBeInTheDocument()
    expect(gameRequests()).toBe(1)

    await poll()

    // The new Turn is known at once; the playback shows it at its own pace (GameViewerPlayback).
    expect(await screen.findByRole('button', { name: '2. Nf3' })).toBeInTheDocument()
    expect(gameRequests()).toBe(2)
  })

  it('stops polling a running Game once it ends', async () => {
    fakePollingClock()
    const gameRequests = serveSnapshots(runningAfter(3), recordedGame)
    openGame()
    await openDetails()
    await within(await screen.findByRole('region', { name: 'Claude baseline (Black)' })).findByRole(
      'status',
      { name: 'Move 2, thinking' },
    )

    await poll()

    expect(await screen.findByRole('button', { name: '2… Forfeit' })).toBeInTheDocument()
    expect(gameRequests()).toBe(2)

    await poll(4)

    expect(gameRequests()).toBe(2)
  })

  it('lists the tool calls of the Turn in progress under the thinking indicator', async () => {
    serveGame({
      ...runningAfter(2),
      turn_in_progress: {
        ply: 3,
        color: 'white',
        agent_id: recordedGame.white_agent.id,
        model_call_count: 2,
        tool_calls: [
          toolCall({ sequence: 1, name: 'list_legal_moves', result: 'Nf3 Nc3 d4' }),
          toolCall({
            sequence: 2,
            name: 'submit_move',
            arguments: '{"move": "Ke3"}',
            result: 'Illegal move.',
            validity: 'illegal_move',
            illegal_move_kind: 'piece_cannot_move_there',
          }),
        ],
      },
    })
    openGame()

    const indicator = await within(
      await screen.findByRole('region', { name: 'GPT baseline (White)' }),
    ).findByRole('status', { name: 'Move 2, thinking' })
    const calls = within(indicator).getByRole('list', { name: 'Steps' })
    expect(
      within(calls)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Used list_legal_movesNf3 Nc3 d4', 'Tried Ke3Illegal move.'])
  })

  it('does not poll a Game that has already ended', async () => {
    fakePollingClock()
    const gameRequests = serveSnapshots(recordedGame)
    openGame()
    await openDetails()
    await screen.findByRole('button', { name: '2… Forfeit' })

    await poll(4)

    expect(gameRequests()).toBe(1)
    expect(screen.queryByText(/, thinking$/)).not.toBeInTheDocument()
  })

  it('keeps showing the Game when one poll fails, and polls on', async () => {
    fakePollingClock()
    // TanStack Query tells React about a change on a later macrotask by default. On a microtask,
    // the render that follows the failed poll happens inside the `act` that waits for it below.
    notifyManager.setScheduler(queueMicrotask)
    onTestFinished(() => notifyManager.setScheduler(defaultScheduler))
    serveSnapshots(runningAfter(2), 502, runningAfter(3))
    const queryClient = openGame()
    await openDetails()
    await screen.findByRole('button', { name: '1… e5' })

    await poll()
    await act(() =>
      vi.waitFor(() =>
        expect(queryClient.getQueryState(['games', recordedGame.id])).toMatchObject({
          status: 'error',
          fetchStatus: 'idle',
        }),
      ),
    )

    expect(screen.getByRole('button', { name: '1… e5' })).toBeInTheDocument()
    expect(screen.queryByText(/Could not load the game/)).not.toBeInTheDocument()

    await poll()

    expect(await screen.findByRole('button', { name: '2. Nf3' })).toBeInTheDocument()
  })

  it('stops polling a Game it could not load', async () => {
    fakePollingClock()
    const gameRequests = serveSnapshots(404)
    openGame()
    expect(await screen.findByText(/Could not load the game: .*404/)).toBeInTheDocument()

    await poll(4)

    expect(gameRequests()).toBe(1)
  })
})
