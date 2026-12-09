import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { baseline } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'

// The default handlers (`@/test/server.ts`) serve `baselineResults` for `baseline`.
async function openResults() {
  window.history.pushState({}, '', `/experiments/${baseline.id}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
  const user = userEvent.setup()
  await user.click(await screen.findByRole('tab', { name: 'Results' }))
  return user
}

function agentOrder(table: HTMLElement): string[] {
  return within(table)
    .getAllByRole('rowheader')
    .map((header) => header.textContent)
}

describe('Experiment results', () => {
  it('shows each Agent with its record, Rating, interval and provisional mark', async () => {
    await openResults()

    const leaderboard = await screen.findByRole('table', { name: 'Leaderboard' })
    const leader = nth(within(leaderboard).getAllByRole('row'), 1)
    expect(within(leader).getByRole('rowheader')).toHaveTextContent(BLACK.name)
    expect(leader).toHaveTextContent('2–0–1')
    expect(leader).toHaveTextContent('1551 (1500–1676) provisional')
    expect(leader).toHaveTextContent('$0.0001')
  })

  it('labels every rate with its unit, per 100 moves or per 100 Turns', async () => {
    await openResults()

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
    const user = await openResults()
    const leaderboard = await screen.findByRole('table', { name: 'Leaderboard' })
    expect(agentOrder(leaderboard)).toEqual([BLACK.name, WHITE.name])

    await user.click(within(leaderboard).getByRole('button', { name: 'Accuracy' }))

    expect(agentOrder(leaderboard)).toEqual([WHITE.name, BLACK.name])
    expect(within(leaderboard).getByRole('columnheader', { name: 'Accuracy' })).toHaveAttribute(
      'aria-sort',
      'descending',
    )
  })

  it('shows the head-to-head matrix, each cell an Agent’s record against an opponent', async () => {
    await openResults()

    const matrix = await screen.findByRole('table', { name: 'Head-to-head' })
    const blackRow = within(matrix).getByRole('rowheader', { name: BLACK.name }).closest('tr')
    expect(blackRow).not.toBeNull()
    expect(blackRow).toHaveTextContent(`${BLACK.name}—2–0–1`)
  })

  it('shows the move-class distribution per Agent with every class named', async () => {
    await openResults()

    const chart = await screen.findByRole('figure', { name: 'Move classes per Agent' })
    for (const name of ['Great move !!', 'Best move ★', 'Blunder ??']) {
      expect(within(chart).getByText(name)).toBeInTheDocument()
    }
  })

  it('says so when no Game has finished yet', async () => {
    server.use(
      http.get('/api/experiments/:id/results', () =>
        HttpResponse.json({
          ...baselineResults,
          leaderboard: baselineResults.leaderboard.map((row) => ({
            ...row,
            games: 0,
            wins: 0,
            losses: 0,
          })),
          head_to_head: [],
        }),
      ),
    )
    await openResults()

    expect(await screen.findByText('No finished Games yet', { exact: false })).toBeInTheDocument()
  })
})
