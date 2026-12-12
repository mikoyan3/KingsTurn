import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import { baseline } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { nth } from '@/test/nth.ts'
import { recordRequests, server } from '@/test/server.ts'
import { EXPERIMENT_POLL_MS, RESULTS_POLL_MS } from './api.ts'

// The default handlers (`@/test/server.ts`) serve `baselineResults` for `baseline`.
async function openTile(tile: 'ahead' | 'quality' | 'tools') {
  window.history.pushState({}, '', `/experiments/${baseline.id}/${tile}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
  await screen.findByRole('heading', { level: 2 })
  return userEvent.setup()
}

function agentOrder(table: HTMLElement): string[] {
  return within(table)
    .getAllByRole('rowheader')
    .map((header) => header.textContent)
}

/** Opens the data table under the chart titled `title` and returns it. */
async function chartData(
  user: Awaited<ReturnType<typeof openTile>>,
  title: string,
): Promise<HTMLElement> {
  const figure = await screen.findByRole('figure', { name: title })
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
  it('shows each Agent with its record, Rating, interval and provisional mark', async () => {
    await openTile('ahead')

    const leaderboard = await screen.findByRole('table', { name: 'Leaderboard' })
    const leader = nth(within(leaderboard).getAllByRole('row'), 1)
    expect(within(leader).getByRole('rowheader')).toHaveTextContent(BLACK.name)
    expect(leader).toHaveTextContent('2–0–1')
    expect(leader).toHaveTextContent('1551 (1500–1676) provisional')
    expect(leader).toHaveTextContent('$0.0001')
  })

  it('labels every rate with its unit, per 100 moves or per 100 Turns', async () => {
    await openTile('ahead')

    const leaderboard = await screen.findByRole('table', { name: 'Leaderboard' })
    for (const header of [
      'Blunders / 100 moves',
      'Illegal attempts / 100 Turns',
      'Malformed calls / 100 Turns',
      'Tool calls / Turn',
      'Cost / move',
      'Latency / Turn (ms)',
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
    const user = await openTile('ahead')
    const leaderboard = await screen.findByRole('table', { name: 'Leaderboard' })

    await user.click(within(leaderboard).getByRole('button', { name: 'Avg centipawn loss' }))

    expect(agentOrder(leaderboard)).toEqual([BLACK.name, WHITE.name])
    expect(
      within(leaderboard).getByRole('columnheader', { name: 'Avg centipawn loss' }),
    ).toHaveAttribute('aria-sort', 'ascending')
  })

  it('shows the head-to-head matrix, each cell an Agent’s record against an opponent', async () => {
    await openTile('ahead')

    const matrix = await screen.findByRole('table', { name: 'Head-to-head' })
    const blackRow = within(matrix).getByRole('rowheader', { name: BLACK.name }).closest('tr')
    expect(blackRow).not.toBeNull()
    expect(blackRow).toHaveTextContent(`${BLACK.name}—2–0–1`)
  })

  it('shows the move-class distribution per Agent with every class named', async () => {
    await openTile('quality')

    const chart = await screen.findByRole('figure', { name: 'Move classes per Agent' })
    const legend = within(chart).getByRole('list', { name: 'Legend' })
    for (const name of ['Great move !!', 'Best move ★', 'Blunder ??']) {
      expect(within(legend).getByText(name)).toBeInTheDocument()
    }
  })

  it('shows each Agent’s calls of each Tool per Turn, 0 for a Tool it never called', async () => {
    await openTile('tools')

    const heatmap = await screen.findByRole('table', { name: 'Tool use' })
    const tools = within(heatmap)
      .getAllByRole('columnheader')
      .map((header) => header.textContent)
    expect(tools).toEqual(['Agent', 'get_board', 'submit_move'])
    expect(rowOf(heatmap, WHITE.name)).toHaveTextContent(`${WHITE.name}0.401.60`)
    expect(rowOf(heatmap, BLACK.name)).toHaveTextContent(`${BLACK.name}0.001.00`)
  })

  it('shows a dash, not 0, for an Agent that has played no Turn', async () => {
    server.use(
      http.get('/api/experiments/:id/results', () =>
        HttpResponse.json({
          ...baselineResults,
          leaderboard: baselineResults.leaderboard.map((row) =>
            row.agent.id === BLACK.id
              ? { ...row, games: 0, turns: 0, tool_calls_per_turn_by_tool: {}, tool_sequences: [] }
              : row,
          ),
        }),
      ),
    )
    await openTile('tools')

    const heatmap = await screen.findByRole('table', { name: 'Tool use' })
    expect(rowOf(heatmap, BLACK.name)).toHaveTextContent(`${BLACK.name}——`)
  })

  it('pools all but the four most error-prone of six Agents as Other Agents', async () => {
    const [first] = baselineResults.leaderboard
    if (!first) throw new Error('no fixture row')
    const six = [1, 2, 3, 4, 5, 6].map((n) => ({
      ...first,
      agent: {
        id: `00000000-0000-4000-8000-00000000090${String(n)}`,
        name: `Agent ${String(n)}`,
        model: 'gpt-test',
      },
      illegal_move_attempts_per_100_turns: n,
    }))
    server.use(
      http.get('/api/experiments/:id/results', () =>
        HttpResponse.json({ ...baselineResults, leaderboard: six, head_to_head: [] }),
      ),
    )
    await openTile('quality')

    const figure = await screen.findByRole('figure', {
      name: 'Illegal move attempts by move number',
    })
    const legend = within(within(figure).getByRole('list', { name: 'Legend' }))
      .getAllByRole('listitem')
      .map((item) => item.textContent)
    expect(legend).toEqual(['Agent 3', 'Agent 4', 'Agent 5', 'Agent 6', 'Other Agents'])
  })

  it('lists each Agent’s most common tool sequences with their share of its Turns', async () => {
    await openTile('tools')

    const sequences = await screen.findByRole('table', { name: 'Most common tool sequences' })
    const rows = within(sequences)
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.textContent)
    expect(rows).toEqual([
      `${BLACK.name}submit_move5 (100%)`,
      `${WHITE.name}submit_move3 (50%)`,
      'get_board → submit_move2 (33%)',
      'submit_move ×31 (17%)',
    ])
  })

  it('shows Illegal move attempts per 100 Turns in each band of ten moves', async () => {
    const user = await openTile('quality')

    const data = await chartData(user, 'Illegal move attempts by move number')
    const bands = within(data)
      .getAllByRole('columnheader')
      .map((header) => header.textContent)
    expect(bands).toEqual(['Agent', 'Moves 1–10', 'Moves 11–20'])
    // WHITE: 4 attempts in 5 Turns on moves 1–2, 1 in 1 Turn on move 14. BLACK never reached 11.
    expect(rowOf(data, WHITE.name)).toHaveTextContent(`${WHITE.name}80.0100.0`)
    expect(rowOf(data, BLACK.name)).toHaveTextContent(`${BLACK.name}0.0—`)
  })

  it('shows the record of each pairing as a graph with its data', async () => {
    const user = await openTile('ahead')

    const data = await chartData(user, 'Head to head')
    expect(rowOf(data, 'gpt-test – claude-test')).toHaveTextContent('gpt-test – claude-test102')
  })

  it.each([
    ['ahead', ['Head to head']],
    ['quality', ['Move classes per Agent', 'Illegal move attempts by move number']],
  ] as const)('offers every graph of "%s" as an SVG and a PNG download', async (tile, graphs) => {
    await openTile(tile)

    for (const name of graphs) {
      const figure = await screen.findByRole('figure', { name })
      expect(within(figure).getByRole('button', { name: 'Download SVG' })).toBeInTheDocument()
      expect(within(figure).getByRole('button', { name: 'Download PNG' })).toBeInTheDocument()
    }
    expect(screen.getAllByRole('figure')).toHaveLength(graphs.length)
  })

  it('leaves Accuracy by game phase and quality against cost off the screen', async () => {
    await openTile('quality')
    await screen.findByRole('figure', { name: 'Move classes per Agent' })

    expect(screen.queryByText(/phase|quality vs cost/i)).not.toBeInTheDocument()
  })

  it('asks again after a failed read', async () => {
    let failing = true
    server.use(
      http.get('/api/experiments/:id/results', () =>
        failing ? problem(503, 'no_database', 'No database.') : HttpResponse.json(baselineResults),
      ),
    )
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    await openTile('ahead')
    await screen.findByRole('alert')

    failing = false
    await act(() => vi.advanceTimersByTimeAsync(RESULTS_POLL_MS))

    expect(await screen.findByRole('table', { name: 'Leaderboard' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reads the results again when another Game has finished', async () => {
    let finished = baseline.games.finished
    server.use(
      http.get('/api/experiments/:id', () =>
        HttpResponse.json({ ...baseline, games: { ...baseline.games, finished } }),
      ),
    )
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    await openTile('ahead')
    await screen.findByRole('table', { name: 'Leaderboard' })
    const requests = recordRequests()
    const results = `GET /api/experiments/${baseline.id}/results`

    await act(() => vi.advanceTimersByTimeAsync(EXPERIMENT_POLL_MS))
    expect(requests).not.toContain(results)
    finished += 1
    await act(() => vi.advanceTimersByTimeAsync(EXPERIMENT_POLL_MS))

    await vi.waitFor(() => expect(requests).toContain(results))
  })

  describe('once the Experiment is idle', () => {
    function idleWith(gamesAwaitingEvaluation: number): void {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
      onTestFinished(() => {
        vi.useRealTimers()
      })
      server.use(
        http.get('/api/experiments/:id', () => HttpResponse.json({ ...baseline, status: 'idle' })),
        http.get('/api/experiments/:id/results', () =>
          HttpResponse.json({
            ...baselineResults,
            games_awaiting_evaluation: gamesAwaitingEvaluation,
          }),
        ),
      )
    }

    it('keeps re-reading the results while a finished Game awaits its evaluation', async () => {
      idleWith(1)
      await openTile('ahead')
      await screen.findByRole('table', { name: 'Leaderboard' })
      const requests = recordRequests()

      await act(() => vi.advanceTimersByTimeAsync(RESULTS_POLL_MS))

      expect(requests).toContain(`GET /api/experiments/${baseline.id}/results`)
      expect(screen.getByText(/^1 finished Game awaits the Referee/)).toBeInTheDocument()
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
