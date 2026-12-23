import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import { baseline, experimentGame } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'
import { EXPERIMENT_POLL_MS, type ExperimentGame, type ExperimentResults } from './api.ts'

// The results tiles draw their charts behind `lazy()` (#214). Load them up front (#270), so the first
// test that opens a tile does not transform Recharts inside its `findBy…` budget under a busy run.
beforeAll(() =>
  Promise.all([import('./components/WhoIsAhead.tsx'), import('./components/PlayQuality.tsx')]),
)

// The default handlers (`@/test/server.ts`) serve `baseline`, its Games and its results.
async function open(path = '/quality') {
  window.history.pushState({}, '', `/experiments/${baseline.id}${path}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
  await screen.findAllByRole('heading', { level: 2 })
  return userEvent.setup()
}

const gameId = (n: number) => `00000000-0000-4000-8000-0000000007${String(n).padStart(2, '0')}`

/** A judged Game, number `n` of the Experiment, with gpt-test's and claude-test's Accuracy. */
function judged(n: number, gpt: number, claude: number): ExperimentGame {
  const gptIsWhite = n % 2 === 1
  return experimentGame({
    id: gameId(n),
    status: 'finished',
    result: '1-0',
    termination: 'checkmate',
    white_agent: gptIsWhite ? WHITE : BLACK,
    black_agent: gptIsWhite ? BLACK : WHITE,
    white_accuracy: gptIsWhite ? gpt : claude,
    black_accuracy: gptIsWhite ? claude : gpt,
    winning_chances: [0.1, 1],
  })
}

const FIVE = [
  judged(1, 80, 50),
  judged(2, 82, 90),
  judged(3, 81, 60),
  judged(4, 79.5, 95),
  judged(5, 80, 70),
]

function serveGames(games: readonly ExperimentGame[]): void {
  server.use(http.get('/api/experiments/:id/games', () => HttpResponse.json(games)))
}

function serveResults(change: Partial<ExperimentResults>): void {
  server.use(
    http.get('/api/experiments/:id/results', () =>
      HttpResponse.json({ ...baselineResults, ...change }),
    ),
  )
}

const dots = () => screen.findByRole('figure', { name: /Accuracy of every game/ })

describe('the play quality tile in the overview', () => {
  it('shows each Agent’s move classes in words, best play first', async () => {
    await open('')

    const classes = await screen.findByRole('list', { name: 'Move classes' })
    const items = within(classes).getAllByRole('listitem')
    const gpt = nth(items, 0)
    const claude = nth(items, 1)
    // Final mix gives the name alone: the Accuracy is on the scoreboard (#257).
    expect(gpt).toHaveTextContent(/^gpt-test/)
    expect(gpt).not.toHaveTextContent('Accuracy')
    expect(
      within(gpt).getByRole('img', {
        name: 'Great move 25%, Best move 25%, Inaccuracy 25%, Blunder 25%',
      }),
    ).toBeInTheDocument()
    expect(
      within(claude).getByRole('img', {
        name: 'Great move 20%, Best move 20%, Inaccuracy 40%, Blunder 20%',
      }),
    ).toBeInTheDocument()
  })

  it('says so for an Agent without a judged Move', async () => {
    serveResults({
      leaderboard: baselineResults.leaderboard.map((row) => ({
        ...row,
        accuracy: null,
        move_classes: { great: 0, best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
      })),
    })
    await open('')

    const classes = await screen.findByRole('list', { name: 'Move classes' })
    expect(within(classes).getAllByText('No move judged yet')).toHaveLength(2)
    expect(within(classes).queryByRole('img')).not.toBeInTheDocument()
  })
})

describe('the Accuracy of every game', () => {
  it('is plain numbers below 5 judged Games, each opening its Game', async () => {
    serveGames([...FIVE.slice(0, 4), experimentGame({ id: gameId(9) })])
    await open()

    const numbers = await screen.findByRole('region', { name: 'Accuracy of every game so far' })
    const gpt = nth(within(numbers).getAllByRole('listitem', { name: 'gpt-test' }), 0)
    expect(gpt).toHaveTextContent('Accuracy 72.5')
    expect(
      within(gpt)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Game 1: 80.0', 'Game 2: 82.0', 'Game 3: 81.0', 'Game 4: 79.5'])
    expect(within(gpt).getByRole('link', { name: 'Game 2: 82.0' })).toHaveAttribute(
      'href',
      `/games/${gameId(2)}`,
    )
    expect(screen.queryByRole('figure', { name: /Accuracy of every game/ })).not.toBeInTheDocument()
  })

  it('is a graph titled with who is steadier from 5 judged Games on', async () => {
    serveGames(FIVE)
    await open()

    const figure = await dots()
    expect(figure).toHaveAccessibleName(
      'gpt-test is steadier from game to game Accuracy of every game',
    )
    expect(within(figure).getAllByRole('link')).toHaveLength(10)
  })

  it('names a dot’s Game when it has the focus, and opens it', async () => {
    serveGames(FIVE)
    const user = await open()
    const dot = within(await dots()).getByRole('link', {
      name: 'Game 2: gpt-test 82.0, against claude-test',
    })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    dot.focus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Game 2: gpt-test 82.0, against claude-test',
    )
    await user.click(dot)

    await vi.waitFor(() => {
      expect(window.location.pathname).toBe(`/games/${gameId(2)}`)
    })
  })

  it('names a dot’s Game while the pointer is on it', async () => {
    serveGames(FIVE)
    const user = await open()
    const dot = within(await dots()).getByRole('link', { name: /^Game 4: claude-test/ })

    await user.hover(dot)
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      'Game 4: claude-test 95.0, against gpt-test',
    )
    await user.unhover(dot)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('keeps naming the dot with the focus when the pointer leaves another one', async () => {
    serveGames(FIVE)
    const user = await open()
    const figure = within(await dots())
    act(() => {
      figure.getByRole('link', { name: /^Game 2: gpt-test/ }).focus()
    })
    const other = figure.getByRole('link', { name: /^Game 4: claude-test/ })

    await user.hover(other)
    expect(screen.getByRole('tooltip')).toHaveTextContent(/^Game 4: claude-test/)
    await user.unhover(other)
    expect(screen.getByRole('tooltip')).toHaveTextContent(/^Game 2: gpt-test/)
  })

  it('stops naming a dot once another judged Game has moved the dots', async () => {
    let games = FIVE
    server.use(http.get('/api/experiments/:id/games', () => HttpResponse.json(games)))
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    await open()
    const figure = within(await dots())
    act(() => {
      figure.getByRole('link', { name: /^Game 2: gpt-test/ }).focus()
    })
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    games = [...FIVE, judged(6, 10, 20)]
    await act(() => vi.advanceTimersByTimeAsync(EXPERIMENT_POLL_MS))

    await vi.waitFor(() => {
      expect(figure.getAllByRole('link')).toHaveLength(12)
    })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('is one Tab stop, with the arrow keys between dots in order of Accuracy', async () => {
    serveGames(FIVE)
    const user = await open()
    const links = within(await dots()).getAllByRole('link')
    expect(links.filter((link) => link.getAttribute('tabindex') === '0')).toHaveLength(1)

    links[0]?.focus()
    expect(links[0]).toHaveAccessibleName(/^Game 4: gpt-test 79.5/)
    await user.keyboard('{ArrowRight}')
    expect(links[1]).toHaveFocus()
    expect(links[1]).toHaveAccessibleName(/^Game 1: gpt-test 80.0/)
    await user.keyboard('{ArrowLeft}')
    expect(links[0]).toHaveFocus()
  })

  it('has its data as a table: each Game with both Accuracies', async () => {
    serveGames(FIVE)
    const user = await open()
    const figure = await dots()

    await user.click(within(figure).getByText('Show the data'))

    const rows = within(within(figure).getByRole('table')).getAllByRole('row')
    expect(rows.map((row) => row.textContent)).toEqual([
      'Gamegpt-testclaude-test',
      'Game 180.050.0',
      'Game 282.090.0',
      'Game 381.060.0',
      'Game 479.595.0',
      'Game 580.070.0',
      'All judged moves72.561.3',
    ])
  })
})

describe('the other graphs of play quality', () => {
  it('are titled with their finding', async () => {
    await open()

    expect(
      await screen.findByRole('figure', { name: /^gpt-test blunders more often so far/ }),
    ).toHaveAccessibleName('gpt-test blunders more often so far Move classes per agent')
    expect(
      screen.getByRole('figure', { name: /Illegal move attempts by move number$/ }),
    ).toHaveAccessibleName(
      'gpt-test tries more illegal moves so far Illegal move attempts by move number',
    )
  })

  it('mark the move classes in the bars with their symbols', async () => {
    await open()

    const figure = await screen.findByRole('figure', { name: /Move classes per agent$/ })
    const bars = figure.querySelector('svg.recharts-surface')
    for (const symbol of ['!!', '★', '?!', '??']) expect(bars).toHaveTextContent(symbol)
  })
})
