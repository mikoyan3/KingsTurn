import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import { baseline, experimentGame } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { server } from '@/test/server.ts'
import { tableRows } from '@/test/tableRows.ts'
import { EXPERIMENT_POLL_MS, RESULTS_POLL_MS, type ExperimentGame } from './api.ts'

// Loaded on demand by the tile; loading it here keeps the first test within its time.
beforeAll(() => import('./components/MiniMatches.tsx'))

/** The id of the Experiment's Game number `n`. */
function id(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

const SWAPPED = { white_agent: BLACK, black_agent: WHITE }

/** Serves `games` as the Experiment's, opens its Games tile and returns once they are shown. */
async function openGames(games: ExperimentGame[], search = ''): Promise<void> {
  server.use(http.get('/api/experiments/:id/games', () => HttpResponse.json(games)))
  window.history.pushState({}, '', `/experiments/${baseline.id}/games${search}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
  await screen.findByRole('group', { name: 'Show the games as' })
  await screen.findAllByRole('link', { name: /^Game \d+$/ })
}

const match = (name: string) => screen.getByRole('listitem', { name })

/** A pair in which each Agent won once: by checkmate, and by the other's Forfeit. */
const pair: ExperimentGame[] = [
  experimentGame({
    id: id(1),
    pair: 1,
    status: 'finished',
    result: '0-1',
    termination: 'checkmate',
    fen: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
    white_accuracy: 40.98,
    black_accuracy: 98.49,
    winning_chances: [-0.11, -0.0918, -1, -1],
  }),
  experimentGame({
    ...SWAPPED,
    id: id(2),
    pair: 1,
    status: 'finished',
    result: '0-1',
    termination: 'forfeit',
    forfeit_reason: 'illegal_move_limit',
    white_accuracy: 70,
    black_accuracy: 90,
    winning_chances: [0.3, 0.2, -0.4],
  }),
]

describe('Games as mini matches', () => {
  it('shows a Game pair as one mini match with its score', async () => {
    await openGames(pair)

    expect(screen.getAllByRole('listitem', { name: /^Mini match/ })).toHaveLength(1)
    expect(match('Mini match 1')).toHaveTextContent('gpt-test1 : 1claude-test')
  })

  it('links each Game to the Game viewer, with its final position', async () => {
    await openGames(pair)

    expect(within(match('Mini match 1')).getByRole('link', { name: 'Game 2' })).toHaveAttribute(
      'href',
      `/games/${id(2)}`,
    )
    expect(screen.getByRole('figure', { name: 'Game 1: final position' })).toHaveTextContent(
      'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
    )
  })

  it('says in plain words who played White and how each Game ended', async () => {
    await openGames(pair)

    expect(screen.getByRole('group', { name: 'Game 1' })).toHaveTextContent(
      /White: ♔gpt-test0claude-test won by checkmate/,
    )
    expect(screen.getByRole('group', { name: 'Game 2' })).toHaveTextContent(
      /White: ♔claude-test0gpt-test won: claude-test tried too many illegal moves/,
    )
  })

  it('has the same Agent on top of the advantage line in both Games, and says which', async () => {
    await openGames(pair)

    expect(match('Mini match 1')).toHaveTextContent(
      'Above the middle line gpt-test is ahead, below it claude-test.',
    )
    // White's chances in Game 2 are claude-test's, so they are turned over.
    const lines = within(match('Mini match 1')).getAllByRole('img', { name: /^Who was ahead/ })
    expect(lines.map((line) => line.getAttribute('aria-label'))).toEqual([
      'Who was ahead, gpt-test on top: gpt-test after 0 of 4 moves, claude-test at the end',
      'Who was ahead, gpt-test on top: gpt-test after 1 of 3 moves, gpt-test at the end',
    ])
  })

  it('shows a Game queued alone as a single Game', async () => {
    await openGames([
      experimentGame({ id: id(1) }),
      ...pair.map((g, i) => ({ ...g, id: id(i + 2) })),
    ])

    const single = match('Single game: game 1')
    expect(within(single).getAllByRole('link')).toHaveLength(1)
    expect(single).toHaveTextContent('Waiting in the queue')
    expect(within(match('Mini match 1')).getByRole('link', { name: 'Game 3' })).toBeInTheDocument()
  })

  it('counts only the other Game when one of a pair was aborted', async () => {
    await openGames(
      pair.map((game, index) =>
        index === 0
          ? game
          : experimentGame({ ...SWAPPED, id: game.id, pair: 1, status: 'aborted' }),
      ),
    )

    expect(match('Mini match 1')).toHaveTextContent('gpt-test0 : 1claude-test')
    expect(screen.getByRole('group', { name: 'Game 2' })).toHaveTextContent('Aborted, no result')
    expect(match('Mini match 1')).toHaveTextContent('One game was aborted and does not count.')
  })

  it('keeps two pairs from the same position apart', async () => {
    await openGames([...pair, ...pair.map((g, i) => ({ ...g, id: id(i + 3), pair: 2 }))])

    const links = within(match('Mini match 2')).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Game 3', 'Game 4'])
  })

  it('shows queued and running Games', async () => {
    await openGames([
      experimentGame({ id: id(1), pair: 1, status: 'running' }),
      experimentGame({ ...SWAPPED, id: id(2), pair: 1 }),
    ])

    expect(screen.getByRole('group', { name: 'Game 1' })).toHaveTextContent('Being played now')
    expect(screen.getByRole('group', { name: 'Game 2' })).toHaveTextContent('Waiting in the queue')
    expect(match('Mini match 1')).toHaveTextContent('gpt-testNo score yetclaude-test')
  })

  it('reads the Games again until the Referee has judged them', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    server.use(
      http.get('/api/experiments/:id', () => HttpResponse.json({ ...baseline, status: 'idle' })),
    )
    const unjudged = { white_accuracy: null, black_accuracy: null, winning_chances: null }
    await openGames(pair.map((game) => ({ ...game, ...unjudged })))
    expect(screen.getByRole('group', { name: 'Game 1' })).toHaveTextContent(
      'The referee has not judged it yet',
    )
    server.use(http.get('/api/experiments/:id/games', () => HttpResponse.json(pair)))

    await act(() => vi.advanceTimersByTimeAsync(RESULTS_POLL_MS))

    expect(await screen.findAllByRole('img', { name: /^Who was ahead/ })).toHaveLength(2)
    expect(screen.getByRole('group', { name: 'Game 1' })).toHaveTextContent(
      'Accuracy: gpt-test 41.0, claude-test 98.5',
    )
  })
})

describe('Games as rows', () => {
  it('switches to one row per Game and keeps the choice in the address', async () => {
    await openGames(pair)

    await userEvent.click(screen.getByRole('button', { name: 'One row per game' }))

    const rows = await tableRows('Games')
    expect(
      rows.map((row) => [row.Game, row['Mini match'], row.White, row['How it ended']]),
    ).toEqual([
      ['Game 1', '1', 'gpt-test', 'claude-test won by checkmate'],
      ['Game 2', '1', 'claude-test', 'gpt-test won: claude-test tried too many illegal moves'],
    ])
    expect(window.location.search).toBe('?view=rows')
    for (const header of ['White’s accuracy', 'Black’s accuracy']) {
      expect(
        screen.getByRole('columnheader', { name: new RegExp(`^${header}`) }),
      ).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'One row per game' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('shows queued and running Games', async () => {
    await openGames(
      [
        experimentGame({ id: id(1), pair: 1, status: 'running' }),
        experimentGame({ ...SWAPPED, id: id(2), pair: 1 }),
      ],
      '?view=rows',
    )

    const rows = await tableRows('Games')
    expect(rows.map((row) => row['How it ended'])).toEqual([
      'Being played now',
      'Waiting in the queue',
    ])
  })

  it('shows 100 Games a page at a time', async () => {
    const games = Array.from({ length: 100 }, (_, index) =>
      experimentGame({
        ...(index % 2 === 0 ? {} : SWAPPED),
        id: id(index + 1),
        pair: Math.floor(index / 2) + 1,
      }),
    )
    await openGames(games, '?view=rows')
    expect(screen.getAllByRole('link', { name: /^Game \d+$/ })).toHaveLength(50)
    expect(screen.getByRole('status', { name: 'Page' })).toHaveTextContent('Games 1–50 of 100')

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('link', { name: 'Game 100' })).toHaveAttribute(
      'href',
      `/games/${id(100)}`,
    )
    expect(screen.queryByRole('link', { name: 'Game 50' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('opens at the Game being played and stays there when the next one starts', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const running = (number: number) =>
      Array.from({ length: 101 }, (_, index) =>
        experimentGame({
          id: id(index + 1),
          status: index + 1 === number ? 'running' : index + 1 < number ? 'aborted' : 'queued',
        }),
      )
    await openGames(running(100), '?view=rows')
    expect(screen.getByRole('link', { name: 'Game 100' })).toBeInTheDocument()
    server.use(http.get('/api/experiments/:id/games', () => HttpResponse.json(running(101))))

    await act(() => vi.advanceTimersByTimeAsync(EXPERIMENT_POLL_MS))

    expect(await screen.findByRole('row', { name: /^Game 100 .*Aborted/ })).toBeInTheDocument()
  })

  it('keeps one Agent on top when the Experiment lists neither', async () => {
    const first = {
      id: id(801),
      name: 'Stranger 1',
      model: 'model-1',
      model_display_name: null,
      model_short_name: null,
    }
    const second = {
      id: id(802),
      name: 'Stranger 2',
      model: 'model-2',
      model_display_name: null,
      model_short_name: null,
    }
    await openGames(
      [
        experimentGame({ id: id(1), pair: 1, white_agent: second, black_agent: first }),
        experimentGame({ id: id(2), pair: 1, white_agent: first, black_agent: second }),
      ].map((game) => ({
        ...game,
        status: 'finished',
        result: '1-0',
        termination: 'checkmate',
        winning_chances: [1],
      })),
    )

    expect(match('Mini match 1')).toHaveTextContent('model-11 : 1model-2')
  })
})
