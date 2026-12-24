import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { baseline } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { nth } from '@/shared/lib/nth.ts'
import { recordRequests, server } from '@/test/server.ts'
import { EXPERIMENT_POLL_MS, RESULTS_POLL_MS } from './api.ts'
import { fakePollTimers } from '@/test/fakeTimers.ts'
import { openAt } from '@/test/openAt.tsx'
import { offLineupAgent, serveExperiment, serveResults } from './testHelpers.tsx'

// The results tiles draw their charts behind `lazy()` (#214). Load them up front (#270), so the first
// test that opens a tile does not transform Recharts inside its `findBy…` budget under a busy run.
beforeAll(() =>
  Promise.all([import('./components/WhoIsAhead.tsx'), import('./components/PlayQuality.tsx')]),
)

// The default handlers (`@/test/server.ts`) serve `baselineResults` for `baseline`.
async function openTile(tile: 'ahead' | 'quality') {
  openAt(`/experiments/${baseline.id}/${tile}`)
  await screen.findByRole('heading', { level: 2 })
  return userEvent.setup()
}

function agentOrder(table: HTMLElement): string[] {
  return within(table)
    .getAllByRole('rowheader')
    .map((header) => header.textContent)
}

/** The graph that shows `subject`; its name may start with its finding. */
const graph = (subject: string) => screen.findByRole('figure', { name: new RegExp(`${subject}$`) })

/** Opens the data table under the chart titled `title` and returns it. */
async function chartData(
  user: Awaited<ReturnType<typeof openTile>>,
  title: string,
): Promise<HTMLElement> {
  const figure = await graph(title)
  await user.click(within(figure).getByText('Show the data'))
  return within(figure).getByRole('table', { name: title })
}

/** The table row whose row header names `agent`; a row of a later table may repeat the Agent. */
function rowOf(table: HTMLElement, agent: string): HTMLElement {
  const row = within(table).getByRole('rowheader', { name: agent }).closest('tr')
  if (!row) throw new Error(`no row for ${agent}`)
  return row
}

describe('the opened results tiles', () => {
  it('shows each Agent with its record, Rating, interval, mark and cost per move', async () => {
    await openTile('ahead')

    const leaderboard = await screen.findByRole('table', { name: 'Leaderboard' })
    const rows = within(leaderboard).getAllByRole('row')
    const [leader, second] = [nth(rows, 1), nth(rows, 2)]
    expect(within(leader).getByRole('rowheader')).toHaveTextContent(BLACK.name)
    expect(leader).toHaveTextContent('2–0–1')
    expect(leader).toHaveTextContent('1551 (1500–1676) provisional')
    expect(leader).toHaveTextContent('$0.0001')
    expect(within(second).getByRole('rowheader')).toHaveTextContent(WHITE.name)
    expect(second).toHaveTextContent('1–0–2')
    expect(second).toHaveTextContent('1449 (1324–1500) provisional')
    expect(second).toHaveTextContent('$0.0001')
  })

  it('explains the Ratings in sentence case', async () => {
    // Research design §33.3.
    await openTile('ahead')

    expect(
      await screen.findByText(
        'Ratings are Bradley–Terry on the Elo scale, the experiment’s average agent at 1500, with a 95% interval; provisional below 10 games.',
      ),
    ).toBeInTheDocument()
  })

  it('labels every rate with its unit, per 100 moves or per 100 Turns', async () => {
    await openTile('ahead')

    const leaderboard = await screen.findByRole('table', { name: 'Leaderboard' })
    for (const header of [
      'Blunders / 100 moves',
      'Illegal attempts / 100 turns',
      'Malformed calls / 100 turns',
      'Tool calls / turn',
      'Cost / move',
      'Latency / turn (ms)',
    ]) {
      expect(within(leaderboard).getByRole('columnheader', { name: header })).toBeInTheDocument()
    }
  })

  it('sorts the leaderboard by a column when its header is clicked', async () => {
    const user = await openTile('ahead')
    const leaderboard = await screen.findByRole('table', { name: 'Leaderboard' })
    expect(agentOrder(leaderboard)).toEqual([BLACK.name, WHITE.name])

    await user.click(within(leaderboard).getByRole('button', { name: 'Accuracy' }))

    expect(agentOrder(leaderboard)).toEqual([WHITE.name, BLACK.name])
    expect(within(leaderboard).getByRole('columnheader', { name: 'Accuracy' })).toHaveAttribute(
      'aria-sort',
      'descending',
    )
  })

  it('sorts a lower-is-better column lowest first', async () => {
    // The lower loss is the second row's, so that the sort has to move it up.
    const [leader, second] = baselineResults.leaderboard
    if (!leader || !second) throw new Error('no fixture rows')
    serveResults({ leaderboard: [leader, { ...second, average_centipawn_loss: 100 }] })
    const user = await openTile('ahead')
    const leaderboard = await screen.findByRole('table', { name: 'Leaderboard' })
    expect(agentOrder(leaderboard)).toEqual([BLACK.name, WHITE.name])

    await user.click(within(leaderboard).getByRole('button', { name: 'Avg centipawn loss' }))

    expect(agentOrder(leaderboard)).toEqual([WHITE.name, BLACK.name])
    expect(
      within(leaderboard).getByRole('columnheader', { name: 'Avg centipawn loss' }),
    ).toHaveAttribute('aria-sort', 'ascending')
  })

  it('shows the move-class distribution per Agent with every class named', async () => {
    await openTile('quality')

    const chart = await graph('Move classes per agent')
    const legend = within(chart).getByRole('list', { name: 'Legend' })
    expect(
      within(legend)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Great move !!',
      'Best move ★',
      'Good move',
      'Inaccuracy ?!',
      'Mistake ?',
      'Blunder ??',
    ])
  })

  it('pools all but the four most error-prone of six Agents as Other Agents', async () => {
    const [first] = baselineResults.leaderboard
    if (!first) throw new Error('no fixture row')
    const six = [1, 2, 3, 4, 5, 6].map((n) => ({
      ...first,
      agent: offLineupAgent(n, 'gpt-test'),
      illegal_move_attempts_per_100_turns: n,
    }))
    const { harness_version } = nth(baseline.agents, 0)
    serveExperiment({ agents: six.map(({ agent }) => ({ ...agent, harness_version })) })
    serveResults({ leaderboard: six, head_to_head: [] })
    await openTile('quality')

    const figure = await graph('Illegal move attempts by move number')
    const legend = within(within(figure).getByRole('list', { name: 'Legend' }))
      .getAllByRole('listitem')
      .map((item) => item.textContent)
    expect(legend).toEqual(['Agent 3', 'Agent 4', 'Agent 5', 'Agent 6', 'Other agents'])
  })

  it('shows Illegal move attempts per 100 Turns in each band of ten moves', async () => {
    const user = await openTile('quality')

    const data = await chartData(user, 'Illegal move attempts by move number')
    const bands = within(data)
      .getAllByRole('columnheader')
      .map((header) => header.textContent)
    expect(bands).toEqual(['Agent', 'Moves 1–10', 'Moves 11–20'])
    // WHITE: 4 attempts in 5 Turns on moves 1–2, 1 in 1 Turn on move 14. BLACK never reached 11.
    expect(rowOf(data, WHITE.model)).toHaveTextContent(`${WHITE.model}80.0100.0`)
    expect(rowOf(data, BLACK.model)).toHaveTextContent(`${BLACK.model}0.0—`)
  })

  it('shows the record of each pairing as a graph with its data', async () => {
    const user = await openTile('ahead')

    const data = await chartData(user, 'Head to head')
    expect(rowOf(data, 'gpt-test – claude-test')).toHaveTextContent('gpt-test – claude-test102')
  })

  it.each([
    ['ahead', ['Head to head']],
    ['quality', ['Move classes per agent', 'Illegal move attempts by move number']],
  ] as const)('offers every graph of "%s" as an SVG and a PNG download', async (tile, graphs) => {
    await openTile(tile)

    for (const name of graphs) {
      const figure = await graph(name)
      expect(within(figure).getByRole('button', { name: 'Download SVG' })).toBeInTheDocument()
      expect(within(figure).getByRole('button', { name: 'Download PNG' })).toBeInTheDocument()
    }
    expect(screen.getAllByRole('figure')).toHaveLength(graphs.length)
  })

  it('leaves Accuracy by game phase and quality against cost off the screen', async () => {
    await openTile('quality')
    await graph('Move classes per agent')

    expect(screen.queryByText(/phase|quality vs cost/i)).not.toBeInTheDocument()
  })

  it('asks again after a failed read', async () => {
    let failing = true
    server.use(
      http.get('/api/experiments/:id/results', () =>
        failing ? problem(503, 'no_database', 'No database.') : HttpResponse.json(baselineResults),
      ),
    )
    fakePollTimers()
    await openTile('ahead')
    await screen.findByRole('alert')

    failing = false
    await act(() => vi.advanceTimersByTimeAsync(RESULTS_POLL_MS))

    expect(await screen.findByRole('table', { name: 'Leaderboard' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reads the results again when another Game has finished', async () => {
    fakePollTimers()
    await openTile('ahead')
    await screen.findByRole('table', { name: 'Leaderboard' })
    const requests = recordRequests()
    const results = `GET /api/experiments/${baseline.id}/results`

    await act(() => vi.advanceTimersByTimeAsync(EXPERIMENT_POLL_MS))
    expect(requests).not.toContain(results)
    serveExperiment({ games: { ...baseline.games, finished: baseline.games.finished + 1 } })
    await act(() => vi.advanceTimersByTimeAsync(EXPERIMENT_POLL_MS))

    await vi.waitFor(() => expect(requests).toContain(results))
  })

  describe('once the Experiment is idle', () => {
    function idleWith(gamesAwaitingEvaluation: number): void {
      fakePollTimers()
      serveExperiment({ status: 'idle' })
      serveResults({ games_awaiting_evaluation: gamesAwaitingEvaluation })
    }

    it('keeps re-reading the results while a finished Game awaits its evaluation', async () => {
      idleWith(1)
      await openTile('ahead')
      await screen.findByRole('table', { name: 'Leaderboard' })
      const requests = recordRequests()

      await act(() => vi.advanceTimersByTimeAsync(RESULTS_POLL_MS))

      expect(requests).toContain(`GET /api/experiments/${baseline.id}/results`)
      expect(screen.getByText(/^1 finished game awaits the referee/)).toBeInTheDocument()
    })

    it('stops re-reading once every finished Game is evaluated', async () => {
      idleWith(0)
      await openTile('ahead')
      await screen.findByRole('table', { name: 'Leaderboard' })
      const requests = recordRequests()

      await act(() => vi.advanceTimersByTimeAsync(RESULTS_POLL_MS))

      expect(requests).not.toContain(`GET /api/experiments/${baseline.id}/results`)
    })
  })
})
