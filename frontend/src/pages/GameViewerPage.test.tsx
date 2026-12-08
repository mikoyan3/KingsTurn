import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { App } from '@/App.tsx'
import type { Evaluation } from '@/api/evaluations.ts'
import type { Game, ToolCall, Turn } from '@/api/games.ts'
import { latestEvaluation, olderEvaluation } from '@/test/fixtures/evaluation.ts'
import {
  AFTER_E4,
  AFTER_E5,
  AFTER_NF3,
  WHITE_NOTE,
  experiments,
  gameWithNotes,
  recordedGame,
  recordedTurn,
} from '@/test/fixtures/game.ts'

// The App loads the Game viewer on demand (issue #129). Load it once up front, so the first test's
// `findBy…` waits are not spent transforming Recharts and react-chessboard under a busy test run.
beforeAll(() => import('@/pages/GameViewerPage.tsx'))

const idleQueue = {
  running: null,
  queued: 0,
  spend_usd: '0',
  stop_requested: false,
  held_reason: null,
}

/**
 * A faked API: `GET /api/games/{id}` answers with `game`, its `/evaluations` with `evaluations`
 * (none by default), `/api/queue` with an idle queue; anything else is a healthy API.
 */
function stubApi(game: Game = recordedGame, evaluations: Evaluation[] = []) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url === `/api/games/${game.id}`) return Response.json(game)
    if (url === `/api/games/${game.id}/evaluations`) return Response.json(evaluations)
    if (url === '/api/experiments') return Response.json(experiments)
    if (url === '/api/queue') return Response.json(idleQueue)
    return Response.json({ status: 'ok', version: '1.0.0', environment: 'test' })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function openGame(gameId = recordedGame.id) {
  window.history.pushState({}, '', `/games/${gameId}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

describe('Game viewer', () => {
  it('shows who played, the move list, and the final position', async () => {
    stubApi()

    openGame()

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
  it('steps through the Game with the arrow keys, showing each move and its ghost arrows', async () => {
    stubApi()
    const user = userEvent.setup()
    openGame()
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
    stubApi()
    const user = userEvent.setup()
    openGame()

    await user.click(await screen.findByRole('button', { name: '1… e5' }))

    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent(`FEN: ${AFTER_E5}`)
  })
  /** The value shown next to `term` in the Turn statistics. */
  function statistic(term: string): string | null {
    const stats = screen.getByRole('region', { name: 'Turn statistics' })
    const label = within(stats).getByText(term, { selector: 'dt' })
    return label.nextElementSibling?.textContent ?? null
  }

  it('shows the trace of the selected Turn, each call expandable to its raw request and response', async () => {
    stubApi()
    const user = userEvent.setup()
    openGame()
    await user.click(await screen.findByRole('button', { name: '1. e4' }))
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
    stubApi(gameWithNotes)
    const user = userEvent.setup()
    openGame(gameWithNotes.id)

    await user.click(await screen.findByRole('button', { name: '1. e4' }))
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
    stubApi()
    const user = userEvent.setup()
    openGame()
    await user.click(await screen.findByRole('button', { name: '1. e4' }))

    await screen.findByText('2 / 6') // the Turn budget arrives with the Experiments
    expect(statistic('Tokens in / out')).toBe('2,400 / 160')
    expect(statistic('Reasoning tokens')).toBe('80')
    expect(statistic('Latency')).toBe('2,000 ms')
    expect(statistic('Cost')).toBe('$0.0025')
    expect(statistic('Model calls')).toBe('2 / 6')
    expect(statistic('Illegal move attempts')).toBe('1 / 3')
    expect(statistic('Malformed tool calls')).toBe('0 / 2')
  })
  it('reaches every move and every trace entry with the keyboard, and never the board', async () => {
    stubApi()
    const user = userEvent.setup()
    openGame()
    await screen.findByRole('button', { name: '2… Forfeit' })
    // The board is a picture: react-chessboard's focusable pieces sit in an inert subtree, which
    // browsers skip when tabbing (jsdom does not implement `inert`, so this is checked directly).
    const board = screen.getByRole('figure', { name: 'Board' })
    const inert = board.querySelector('[inert]')
    expect(inert).not.toBeNull()
    for (const piece of board.querySelectorAll('[tabindex]'))
      expect(inert).toContainElement(piece as HTMLElement)
    const tabTo = async (name: RegExp) => {
      for (let i = 0; i < 100 && !document.activeElement?.textContent?.match(name); i += 1) {
        await user.tab()
      }
      return document.activeElement
    }

    expect(await tabTo(/^1\. e4$/)).toHaveAccessibleName('1. e4')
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
      tool_calls: [recordedTurn(0).tool_calls[0] as ToolCall],
      model_calls: recordedTurn(0).model_calls.slice(0, 1),
      infrastructure_events: [
        {
          sequence: 1,
          model_call_sequence: 2,
          kind: 'transient_failure',
          message: 'HTTP 429: rate limited',
          latency_ms: 300,
          raw_request: null,
          raw_response: '{"error": "rate limited"}',
        },
        {
          sequence: 2,
          model_call_sequence: null,
          kind: 'provider_unavailable',
          message: 'Provider unavailable after retries',
          latency_ms: 30_000,
          raw_request: '{"request": "retry"}',
          raw_response: null,
        },
      ],
    }
    stubApi({ ...recordedGame, status: 'aborted', turns: [aborted] })
    const user = userEvent.setup()
    openGame()
    const timeline = await screen.findByRole('list', { name: 'Timeline' })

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
})

describe('Game viewer with the Referee Evaluations', () => {
  it('marks each judged move with its class symbol, named for screen readers', async () => {
    stubApi(recordedGame, [olderEvaluation, latestEvaluation])

    openGame()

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
    stubApi(recordedGame, [latestEvaluation])
    const user = userEvent.setup()
    openGame()

    const graph = await screen.findByRole('figure', { name: 'Winning chances for White' })
    // One point per judged move, from White's view: after e5 Black stands at −0.30, White +0.30.
    expect(
      within(graph)
        .getAllByRole('button')
        .map((point) => point.getAttribute('aria-label')),
    ).toEqual(['1. e4: White +0.05', '1… e5: White +0.30', '2. Nf3: White +0.30'])

    await user.click(within(graph).getByRole('button', { name: '1… e5: White +0.30' }))

    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent(`FEN: ${AFTER_E5}`)
    // The graph is one Tab stop: the selected point.
    expect(
      within(graph)
        .getAllByRole('button')
        .filter((point) => point.getAttribute('tabindex') === '0')
        .map((point) => point.getAttribute('aria-label')),
    ).toEqual(['1… e5: White +0.30'])
    expect(screen.getByRole('button', { name: '1… e5 Mistake' })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  it("draws the Referee's best move as an arrow only when it is switched on", async () => {
    stubApi(recordedGame, [latestEvaluation])
    const user = userEvent.setup()
    openGame()
    await user.click(await screen.findByRole('button', { name: '1… e5 Mistake' }))
    const board = screen.getByRole('figure', { name: 'Board' })
    const toggle = screen.getByRole('switch', { name: "Referee's best move" })

    expect(toggle).not.toBeChecked()
    expect(board).not.toHaveTextContent('Referee best move')

    await user.click(toggle)

    // The move the Referee preferred where Black played e5.
    expect(board).toHaveTextContent('Referee best move: c7 to c5.')

    await user.click(screen.getByRole('button', { name: '2… Forfeit' }))

    expect(board).not.toHaveTextContent('Referee best move') // a Forfeit has no judged move
  })

  it('sums the Game up: its result, how it ended and the totals of each Agent', async () => {
    stubApi(recordedGame, [latestEvaluation])
    openGame()

    const summary = await screen.findByRole('region', { name: 'Game summary' })
    expect(within(summary).getByText('1-0')).toBeInTheDocument()
    expect(within(summary).getByText('Forfeit: illegal move limit')).toBeInTheDocument()
    const table = await within(summary).findByRole('table', { name: 'Move quality by Agent' })
    expect(
      within(table)
        .getAllByRole('row')
        .map((row) =>
          within(row)
            .getAllByRole(row.querySelector('th[scope="col"]') ? 'columnheader' : 'cell')
            .map((cell) => cell.textContent),
        ),
    ).toEqual([
      // Each class column shows its symbol and names the class for screen readers.
      [
        'Agent',
        'Accuracy',
        'Avg centipawn loss',
        '!!Great move',
        '★Best move',
        '?!Inaccuracy',
        '?Mistake',
        '??Blunder',
        'Illegal move attempts',
      ],
      ['GPT baseline (White)', '100.0', '0', '1', '1', '0', '0', '0', '1'],
      ['Claude baseline (Black)', '41.5', '120', '0', '0', '0', '1', '0', '3'],
    ])
  })

  it('sums up a Game the Referee has not judged with its result alone', async () => {
    stubApi(recordedGame, [])
    openGame()

    const summary = await screen.findByRole('region', { name: 'Game summary' })
    expect(within(summary).getByText('1-0')).toBeInTheDocument()
    expect(within(summary).getByText('Not evaluated by the Referee yet.')).toBeInTheDocument()
    expect(within(summary).queryByRole('table')).not.toBeInTheDocument()
  })

  it('does not ask for the Evaluations of an aborted Game, which is never evaluated', async () => {
    const fetchMock = stubApi({
      ...recordedGame,
      status: 'aborted',
      result: null,
      termination: null,
    })
    openGame()

    await screen.findByRole('region', { name: 'Game summary' })

    expect(fetchMock.mock.calls.map(([input]) => String(input))).not.toContain(
      `/api/games/${recordedGame.id}/evaluations`,
    )
  })

  it('shows the newest Evaluation set and lets an older one be chosen', async () => {
    stubApi(recordedGame, [olderEvaluation, latestEvaluation])
    const user = userEvent.setup()
    openGame()
    const picker = await screen.findByRole('combobox', { name: 'Evaluation set' })

    expect(
      within(picker)
        .getAllByRole('option')
        .map((option) => option.textContent?.replace(/^\S+ \S+ · /, '')),
    ).toEqual(['Stockfish 15.1 · 1,000,000 nodes', 'Stockfish 15.1 · 20,000 nodes'])
    expect(screen.getByRole('button', { name: '1… e5 Mistake' })).toBeInTheDocument()

    await user.selectOptions(picker, 'evaluation-1')

    expect(screen.getByRole('button', { name: '1… e5 Inaccuracy' })).toBeInTheDocument()
  })
})

describe('Game viewer polling', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  /**
   * Only the polling interval runs on fake time; promises, React and TanStack's notifications keep
   * real timers, so the screen is awaited with `findBy…` after each poll.
   */
  function fakePollingClock() {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  }

  async function poll(ms: number) {
    await act(() => vi.advanceTimersByTimeAsync(ms))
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
   * A faked API whose `GET /api/games/{id}` answers with `snapshots` in turn, then the last. A
   * number is an HTTP error status instead of a Game.
   */
  function stubSnapshots(...snapshots: (Game | number)[]) {
    let served = 0
    const gameRequests = () => served
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url === `/api/games/${recordedGame.id}`) {
          const snapshot = snapshots[Math.min(served, snapshots.length - 1)]
          served += 1
          return typeof snapshot === 'number'
            ? new Response(null, { status: snapshot })
            : Response.json(snapshot)
        }
        if (url === `/api/games/${recordedGame.id}/evaluations`) return Response.json([])
        if (url === '/api/experiments') return Response.json(experiments)
        return Response.json({ status: 'ok', version: '1.0.0', environment: 'test' })
      }),
    )
    return gameRequests
  }

  it('re-fetches a running Game every 2.5 s, following its newest move, and stops when it ends', async () => {
    fakePollingClock()
    const gameRequests = stubSnapshots(runningAfter(2), runningAfter(3), recordedGame)
    openGame()
    const main = screen.getByRole('main')

    expect(
      await within(main).findByRole('status', { name: 'GPT baseline (White) is thinking…' }),
    ).toBeInTheDocument()
    expect(gameRequests()).toBe(1)

    await poll(2500)

    expect(await screen.findByRole('button', { name: '2. Nf3' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    expect(gameRequests()).toBe(2)
    expect(
      within(main).getByRole('status', { name: 'Claude baseline (Black) is thinking…' }),
    ).toBeInTheDocument()

    await poll(2500)

    expect(await screen.findByRole('button', { name: '2… Forfeit' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    expect(gameRequests()).toBe(3)
    expect(screen.queryByText(/is thinking…/)).not.toBeInTheDocument()

    await poll(10_000)

    expect(gameRequests()).toBe(3)
  })

  it('lists the tool calls of the Turn in progress under the thinking indicator', async () => {
    stubApi({
      ...runningAfter(2),
      turn_in_progress: {
        ply: 3,
        color: 'white',
        agent_id: recordedGame.white_agent.id,
        model_call_count: 2,
        tool_calls: [
          {
            sequence: 1,
            model_call_sequence: 1,
            call_id: 'call_1',
            name: 'list_legal_moves',
            arguments: '{}',
            result: 'Nf3 Nc3 d4',
            validity: 'valid',
            illegal_move_kind: null,
          },
          {
            sequence: 2,
            model_call_sequence: 2,
            call_id: 'call_2',
            name: 'submit_move',
            arguments: '{"move": "Ke3"}',
            result: 'Illegal move.',
            validity: 'illegal_move',
            illegal_move_kind: 'piece_cannot_move_there',
          },
        ],
      },
    })
    openGame()

    const indicator = await screen.findByRole('status', {
      name: 'GPT baseline (White) is thinking…',
    })
    const calls = within(indicator).getByRole('list', { name: 'Tool calls so far' })
    expect(
      within(calls)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'list_legal_moves · Valid',
      'submit_move Ke3 · Illegal move (piece cannot move there)',
    ])
  })

  it('does not poll a Game that has already ended', async () => {
    fakePollingClock()
    const gameRequests = stubSnapshots(recordedGame)
    openGame()
    await screen.findByRole('button', { name: '2… Forfeit' })

    await poll(10_000)

    expect(gameRequests()).toBe(1)
    expect(screen.queryByText(/is thinking…/)).not.toBeInTheDocument()
  })

  it('keeps showing the Game when one poll fails, and polls on', async () => {
    fakePollingClock()
    const gameRequests = stubSnapshots(runningAfter(2), 502, runningAfter(3))
    openGame()
    await screen.findByRole('button', { name: '1… e5' })

    await poll(2500)
    await vi.waitFor(() => expect(gameRequests()).toBe(2))
    await act(() => new Promise((resolve) => setTimeout(resolve, 50))) // let the 502 settle

    expect(screen.getByRole('button', { name: '1… e5' })).toBeInTheDocument()
    expect(screen.queryByText(/Could not load the Game/)).not.toBeInTheDocument()

    await poll(2500)

    expect(await screen.findByRole('button', { name: '2. Nf3' })).toBeInTheDocument()
  })

  it('stops polling a Game it could not load', async () => {
    fakePollingClock()
    const gameRequests = stubSnapshots(404)
    openGame()
    expect(await screen.findByText(/Could not load the Game: .*404/)).toBeInTheDocument()

    await poll(10_000)

    expect(gameRequests()).toBe(1)
  })
})
