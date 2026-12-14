import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import type { GameResponse as Game, QueueStatusResponse } from '@/shared/api/contract.ts'
import { baseline, baselineGames, experiments, fresh } from '@/test/fixtures/experiments.ts'
import {
  BLACK,
  EXPERIMENT_ID,
  recordedGame,
  recordedTurn,
  START_FEN,
  WHITE,
} from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { idleQueue } from '@/test/fixtures/queue.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { nth } from '@/test/nth.ts'
import { recordRequests, server } from '@/test/server.ts'

// The board's code loads on demand: import it once here, so no test waits for its transform.
beforeAll(() => import('@/features/games'))

function openHome() {
  window.history.pushState({}, '', '/')
  render(<App queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} />)
}

const runningQueue: QueueStatusResponse = {
  ...idleQueue,
  running: { id: recordedGame.id, white_agent: WHITE.name, black_agent: BLACK.name },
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

const serveQueue = (queue: QueueStatusResponse) =>
  server.use(http.get('/api/queue', () => HttpResponse.json(queue)))
const serveGame = (game: Game) =>
  server.use(http.get(`/api/games/${game.id}`, () => HttpResponse.json(game)))
/** Serves the recorded Game as the most recently finished one. */
const serveLatest = () =>
  server.use(
    http.get('/api/games/latest', () =>
      HttpResponse.json({ game: { ...nth(baselineGames, 0), id: recordedGame.id } }),
    ),
  )

const currentGame = () => screen.findByRole('region', { name: 'Current game' })

describe('Home: the running Game', () => {
  it("shows its board in Final mix's larger frame", async () => {
    serveQueue(runningQueue)
    serveGame(runningAfter(1))
    openHome()

    const game = await currentGame()
    expect(await within(game).findByRole('figure', { name: 'Board' })).toHaveClass('board-slab')
  })

  it('shows its board, who is thinking, the last Move and the way to watch it', async () => {
    serveQueue(runningQueue)
    serveGame(runningAfter(1))
    openHome()

    const game = await currentGame()
    expect(
      await within(game).findByRole('heading', { level: 1, name: 'claude-test is thinking' }),
    ).toBeInTheDocument()
    expect(within(game).getByText('Live now')).toBeInTheDocument()
    expect(within(game).getByRole('figure', { name: 'Board' })).toHaveTextContent(
      'Last move: e2 to e4.',
    )
    expect(within(game).getByRole('link', { name: 'Watch the game' })).toHaveAttribute(
      'href',
      `/games/${recordedGame.id}`,
    )
  })

  it('shows the start position and no last Move before the first Turn ends', async () => {
    serveQueue(runningQueue)
    serveGame(runningAfter(0))
    openHome()

    const game = await currentGame()
    expect(
      await within(game).findByRole('heading', { level: 1, name: 'gpt-test is thinking' }),
    ).toBeInTheDocument()
    expect(within(game).getByRole('figure', { name: 'Board' })).toHaveTextContent(START_FEN)
    expect(within(game).queryByText(/ on 1\. /)).not.toBeInTheDocument()
  })

  it('quotes the words behind the last Move with the Agent they came from', async () => {
    const played = runningAfter(1)
    const first = recordedTurn(0)
    played.turns = [
      {
        ...first,
        model_calls: first.model_calls.map((call, i) =>
          i === 1 ? { ...call, reply_text: 'I take the centre.' } : call,
        ),
      },
    ]
    serveQueue(runningQueue)
    serveGame(played)
    openHome()

    expect(
      await within(await currentGame()).findByText('gpt-test on 1. e4: “I take the centre.”'),
    ).toBeInTheDocument()
  })

  it('does not take ← / → from the page', async () => {
    serveQueue(runningQueue)
    serveGame(runningAfter(2))
    openHome()
    const board = await within(await currentGame()).findByRole('figure', { name: 'Board' })

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    })

    expect(board).toHaveTextContent('Last move: e7 to e5.')
  })
})

describe('Home: the running Game, live', () => {
  it('plays new Turns one Move at a time, then keeps the ended Game as the latest result', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    let queue = runningQueue
    let game = runningAfter(1)
    server.use(
      http.get('/api/queue', () => HttpResponse.json(queue)),
      http.get(`/api/games/${recordedGame.id}`, () => HttpResponse.json(game)),
    )
    serveLatest()
    openHome()
    const soon = { interval: 1, timeout: 5000 }
    const board = await vi.waitFor(() => screen.getByRole('figure', { name: 'Board' }), soon)
    expect(board).toHaveTextContent('Last move: e2 to e4.')

    // The Game ends, and three Turns arrive in one poll.
    queue = idleQueue
    game = recordedGame
    const marks: string[] = []
    const end = Date.now() + 30_000
    while (Date.now() < end && screen.queryByText(/^Latest result/) === null) {
      await act(() => vi.advanceTimersByTimeAsync(100))
      const mark = /Last move: \w\d to \w\d/.exec(board.textContent)?.[0]
      if (mark !== undefined && marks.at(-1) !== mark) marks.push(mark)
    }

    expect(marks).toEqual(['Last move: e2 to e4', 'Last move: e7 to e5', 'Last move: g1 to f3'])
    expect(board).toBeInTheDocument() // the same board: the Game was never swapped out
    expect(
      screen.getByRole('heading', { name: 'gpt-test won by forfeit (illegal move limit)' }),
    ).toBeInTheDocument()
  })
})

describe('Home: no running Game', () => {
  it('shows the latest finished Game with its result', async () => {
    serveLatest()
    serveGame(recordedGame)
    openHome()

    const game = await currentGame()
    expect(
      await within(game).findByRole('heading', {
        name: 'gpt-test won by forfeit (illegal move limit)',
      }),
    ).toBeInTheDocument()
    // With the time it ended (the fixture's `finished_at`).
    expect(within(game).getByText(/^Latest result · \d/)).toBeInTheDocument()
    expect(within(game).getByRole('link', { name: 'Watch the game' })).toHaveAttribute(
      'href',
      `/games/${recordedGame.id}`,
    )
    expect(within(game).getByRole('link', { name: 'See the match' })).toHaveAttribute(
      'href',
      `/experiments/${EXPERIMENT_ID}`,
    )
  })

  it('shows the latest Game without downloading the chart library, which Home does not use', async () => {
    // Home shows a board but no graph: the chart library stays with the Game viewer (#225).
    const loaded: string[] = []
    vi.resetModules()
    vi.doMock('recharts', async (importOriginal) => {
      loaded.push('recharts')
      return importOriginal()
    })
    onTestFinished(() => {
      vi.doUnmock('recharts')
    })
    const { App: FreshApp } = await import('@/app/App.tsx')
    serveLatest()
    serveGame(recordedGame)
    window.history.pushState({}, '', '/')
    render(
      <FreshApp queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} />,
    )

    const game = await currentGame()
    expect(
      await within(game).findByRole('figure', { name: 'Board' }, { timeout: 20_000 }),
    ).toBeInTheDocument()
    expect(loaded).toEqual([])
  }, 30_000)

  it('says how to start when no Game was ever played', async () => {
    openHome()

    const game = await currentGame()
    expect(
      await within(game).findByRole('heading', { level: 1, name: 'No game has been played yet' }),
    ).toBeInTheDocument()
    expect(within(game).getByRole('link', { name: 'New experiment' })).toHaveAttribute(
      'href',
      '/experiments/new',
    )
  })

  it('says why the first Game is still waiting', async () => {
    serveQueue({ ...idleQueue, queued: 2, held_reason: 'It could break the global Spending cap.' })
    openHome()

    const game = await currentGame()
    expect(
      await within(game).findByRole('heading', {
        level: 1,
        name: 'The first game is waiting to start',
      }),
    ).toBeInTheDocument()
    expect(within(game).getByText(/It could break the global Spending cap/)).toBeInTheDocument()
  })
})

describe('Home: Experiments', () => {
  const tile = async (name: string) => {
    const section = await screen.findByRole('region', { name: 'Your experiments' })
    const link = await within(section).findByRole('link', { name })
    const item = link.closest('li')
    if (item === null) throw new Error(`No tile for ${name}`)
    return within(item)
  }

  it('shows the score of two Agents, the progress and the status, and links to the Experiment', async () => {
    openHome()

    const shown = await tile('Baseline')
    expect(shown.getByRole('link')).toHaveAttribute('href', `/experiments/${baseline.id}`)
    const agents = shown.getAllByRole('listitem').map((item) => item.textContent)
    // A badge's letter, then the Agent's name for screen readers.
    expect(agents).toEqual(['GGPT baseline', 'CClaude baseline'])
    // GPT baseline won 1 and lost 2 (results.ts).
    expect(await shown.findByText('1 : 2')).toBeInTheDocument()
    expect(shown.getByText('A game is live. 3 of 6 games played, 1 aborted')).toBeInTheDocument()
  })

  it('names the leader of three or more Agents, with care while there are few Games', async () => {
    const third = {
      ...nth(baseline.agents, 0),
      id: '00000000-0000-4000-8000-00000000c003',
      name: 'Llama baseline',
      model: 'Llama-test',
    }
    server.use(
      http.get('/api/experiments', () =>
        HttpResponse.json([{ ...baseline, agents: [...baseline.agents, third] }]),
      ),
    )
    openHome()

    const shown = await tile('Baseline')
    expect(await shown.findByText('Claude baseline leads so far')).toBeInTheDocument()
  })

  it('says when there is no score yet, without asking for one', async () => {
    const requests = recordRequests()
    openHome()

    const shown = await tile(fresh.name)
    expect(shown.getByText('No score yet')).toBeInTheDocument()
    expect(shown.getByText('New. No games yet')).toBeInTheDocument()
    expect(requests).not.toContain(`GET /api/experiments/${fresh.id}/results`)
  })
})

describe('Home: the Experiments when a Game ends', () => {
  it('never goes back to the counts from before the Game', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    // One queued Game is polled for until it runs.
    let queue: QueueStatusResponse = { ...idleQueue, queued: 1 }
    let finished = 1
    let answering = true
    server.use(
      http.get('/api/queue', () => HttpResponse.json(queue)),
      http.get('/api/experiments', () =>
        answering
          ? HttpResponse.json([
              { ...baseline, games: { queued: 0, running: 0, finished, aborted: 0 } },
            ])
          : new Promise<never>(() => {}),
      ),
    )
    serveGame(runningAfter(1))
    const soon = { interval: 1, timeout: 5000 }
    const poll = () => act(() => vi.advanceTimersByTimeAsync(3000))
    openHome()
    await vi.waitFor(() => screen.getByText('Active. 1 game played'), soon)

    queue = runningQueue
    finished = 2
    await poll()
    await vi.waitFor(() => screen.getByText('Active. 2 games played'), soon)
    answering = false // the read after the Game is still on its way
    queue = idleQueue
    await poll()

    await vi.waitFor(() => screen.getByRole('button', { name: 'Game queue: Idle' }), soon)
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(screen.getByText('Active. 2 games played')).toBeInTheDocument()
  })
})

describe('Home: one part fails', () => {
  const failed = () => problem(500, 'internal_error', 'Something broke.')

  it('keeps the Experiments when the latest Game cannot be read', async () => {
    server.use(http.get('/api/games/latest', failed))
    openHome()

    expect(await within(await currentGame()).findByRole('alert')).toHaveTextContent(
      /could not be loaded/,
    )
    expect(await screen.findByRole('link', { name: 'Baseline' })).toBeInTheDocument()
  })

  it('keeps the Game when the Experiments cannot be read', async () => {
    serveLatest()
    serveGame(recordedGame)
    server.use(http.get('/api/experiments', failed))
    openHome()

    expect(
      await screen.findByRole('heading', { name: 'gpt-test won by forfeit (illegal move limit)' }),
    ).toBeInTheDocument()
    const section = screen.getByRole('region', { name: 'Your experiments' })
    expect(await within(section).findByRole('alert')).toHaveTextContent(/could not be loaded/)
  })

  it('keeps the latest result when the Game queue cannot be read, and says so', async () => {
    serveLatest()
    serveGame(recordedGame)
    server.use(http.get('/api/queue', failed))
    openHome()

    const game = await currentGame()
    expect(
      await within(game).findByRole('heading', {
        name: 'gpt-test won by forfeit (illegal move limit)',
      }),
    ).toBeInTheDocument()
    expect(
      within(game).getByText(/could not be checked whether a game is running/i),
    ).toBeInTheDocument()
  })

  it('keeps the other tiles when one score cannot be read', async () => {
    server.use(
      http.get('/api/experiments', () =>
        HttpResponse.json([
          ...experiments,
          { ...baseline, id: '00000000-0000-4000-8000-00000000b003', name: 'Broken' },
        ]),
      ),
      http.get('/api/experiments/:id/results', ({ params }) =>
        params.id === baseline.id ? HttpResponse.json(baselineResults) : failed(),
      ),
    )
    openHome()

    expect(await screen.findByText('Score could not be loaded')).toBeInTheDocument()
    expect(await screen.findByText('1 : 2')).toBeInTheDocument()
  })
})
