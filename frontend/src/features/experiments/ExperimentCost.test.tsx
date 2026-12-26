import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it, vi } from 'vitest'
import { RESULTS_POLL_MS, type ExperimentCost } from './api.ts'
import { openAt } from '@/test/openAt.tsx'
import { serveExperiment } from './testHelpers.tsx'
import { baseline, baselineGames } from '@/test/fixtures/experiments.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { baselineCost } from '@/test/fixtures/spending.ts'
import { nth } from '@/shared/lib/nth.ts'
import { fakePollTimers } from '@/test/fakeTimers.ts'
import { recordRequests, server } from '@/test/server.ts'
import { tableRows } from '@/test/tableRows.ts'

// The default handlers (`@/test/server.ts`) serve `baselineCost` for `baseline`.
async function openCost() {
  const { queryClient } = openAt(`/experiments/${baseline.id}/cost`)
  await screen.findByRole('heading', { level: 2 })
  return queryClient
}

function serveCost(change: Partial<ExperimentCost>): void {
  server.use(
    http.get('/api/experiments/:id/cost', () => HttpResponse.json({ ...baselineCost, ...change })),
  )
}

describe('the opened Cost tile', () => {
  it("shows the Experiment's spend against its cap and its cost per Move", async () => {
    await openCost()

    expect(await screen.findByText('$0.4213 of the $10.00 spending cap (4.2%)')).toBeInTheDocument()
    expect(screen.getByText('79 moves in 81 turns · $0.0053 per move')).toBeInTheDocument()
  })

  it('breaks the spend down by Agent, with each one’s cost per Move', async () => {
    await openCost()

    expect(await tableRows('Cost by agent')).toEqual([
      {
        Agent: 'GPT baseline',
        Model: 'gpt-test',
        Spend: '$0.2120',
        Turns: '41',
        Moves: '40',
        'Cost per move': '$0.0053',
      },
      {
        Agent: 'Claude baseline',
        Model: 'claude-test',
        Spend: '$0.2093',
        Turns: '40',
        Moves: '39',
        'Cost per move': '$0.0054',
      },
    ])
  })

  it('breaks the spend down by Game in play order, a dash where nothing was played', async () => {
    await openCost()

    const rows = await tableRows('Cost by game')
    expect(
      rows.map((row) => [row.Game, row.Status, row.Spend, row.Moves, row['Cost per move']]),
    ).toEqual([
      ['Game 1', 'Finished', '$0.4213', '79', '$0.0053'],
      ['Game 2', 'Queued', '$0.0000', '0', '—'],
      ['Game 3', 'Queued', '$0.0000', '0', '—'],
    ])
  })

  it('links a Game of the breakdown to the Game viewer', async () => {
    await openCost()

    expect(await screen.findByRole('link', { name: 'Game 1' })).toHaveAttribute(
      'href',
      `/games/${nth(baselineGames, 0).id}`,
    )
  })

  it('names the Agents of each Game by display name and setup', async () => {
    serveExperiment({
      agents: baseline.agents.map((agent) => ({
        ...agent,
        name: `${agent.model} · ${agent.harness_version.name}`,
        model_display_name: `Plain ${agent.model}`,
      })),
    })
    await openCost()

    const [first] = await tableRows('Cost by game')
    expect(first).toMatchObject({
      White: 'Plain gpt-test · baseline v1',
      Black: 'Plain claude-test · baseline v1',
    })
  })

  it('sorts Games by cost per Move, one with an unknown cost last either way', async () => {
    // Play order differs from both sorted orders, so that a sort which does nothing fails.
    serveCost({
      games: [
        { ...nth(baselineCost.games, 0), cost_per_move_usd: null },
        { ...nth(baselineCost.games, 1), cost_per_move_usd: '0.0040' },
        { ...nth(baselineCost.games, 2), cost_per_move_usd: '0.0080' },
      ],
    })
    await openCost()
    const user = userEvent.setup()
    const table = await screen.findByRole('table', { name: 'Cost by game' })
    const header = within(table).getByRole('button', { name: /Cost per move/ })
    const costs = async () => (await tableRows('Cost by game')).map((row) => row['Cost per move'])
    expect(await costs()).toEqual(['—', '$0.0040', '$0.0080'])

    await user.click(header)
    expect(await costs()).toEqual(['$0.0080', '$0.0040', '—'])

    await user.click(header)
    expect(await costs()).toEqual(['$0.0040', '$0.0080', '—'])
  })

  it('says when model calls had no price, so the cost per Move is unknown', async () => {
    serveCost({ unpriced_model_calls: 2, cost_per_move_usd: null })
    await openCost()

    expect(
      await screen.findByText('2 model calls had no price: their cost is not counted.'),
    ).toBeInTheDocument()
    expect(screen.getByText('79 moves in 81 turns · — per move')).toBeInTheDocument()
  })

  it('says it in the singular for one model call without a price', async () => {
    serveCost({ unpriced_model_calls: 1, cost_per_move_usd: null })
    await openCost()

    expect(
      await screen.findByText('1 model call had no price: its cost is not counted.'),
    ).toBeInTheDocument()
  })

  it('has its parts as headings below the title of the tile', async () => {
    await openCost()

    expect(await screen.findByRole('heading', { level: 3, name: 'By agent' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'By game' })).toBeInTheDocument()
  })

  it('says when the cost could not be loaded', async () => {
    server.use(
      http.get('/api/experiments/:id/cost', () => problem(503, 'no_database', 'No database.')),
    )
    await openCost()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^The cost could not be loaded: .* Check that the API is running, then reload the page\.$/,
    )
  })
})

describe('when a later read of the cost fails', () => {
  it('keeps the breakdown it has', async () => {
    serveExperiment({ status: 'active' })
    const queryClient = await openCost()
    expect(await screen.findByText(/^\$0\.4213 of the/)).toBeInTheDocument()

    server.use(
      http.get('/api/experiments/:id/cost', () => problem(503, 'no_database', 'No database.')),
    )
    // The next poll, without waiting for it.
    const costKey = ['experiments', baseline.id, 'cost']
    await act(() => queryClient.refetchQueries({ queryKey: costKey }))

    expect(
      queryClient.getQueryCache().find({ queryKey: costKey, exact: false })?.state.status,
    ).toBe('error')
    expect(screen.getByRole('table', { name: 'Cost by agent' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('when the Experiment stops being active', () => {
  it('reads the cost once more, so the last Game’s Turns are counted', async () => {
    const queryClient = await openCost()
    expect(await screen.findByText(/^\$0\.4213 of the/)).toBeInTheDocument()

    // The last Game has ended: its final Turns are stored and the Experiment is idle. Only the
    // Experiment is read again here, as when its poll comes just before the cost's would have.
    serveExperiment({ status: 'idle' })
    serveCost({ spend_usd: '0.5000000000' })
    await act(() =>
      queryClient.refetchQueries({ queryKey: ['experiments', baseline.id], exact: true }),
    )

    expect(await screen.findByText(/^\$0\.5000 of the/)).toBeInTheDocument()
  })

  it('keeps the last cost when that read fails, and asks again only until it has the final one', async () => {
    fakePollTimers()
    serveExperiment({ status: 'active' })
    const queryClient = await openCost()
    expect(await screen.findByText(/^\$0\.4213 of the/)).toBeInTheDocument()

    serveExperiment({ status: 'idle' })
    let reads = 0
    server.use(
      http.get('/api/experiments/:id/cost', () => {
        reads += 1
        return problem(503, 'no_database', 'No database.')
      }),
    )
    await act(() =>
      queryClient.refetchQueries({ queryKey: ['experiments', baseline.id], exact: true }),
    )
    await vi.waitFor(() => {
      expect(reads).toBe(1)
      expect(queryClient.isFetching()).toBe(0)
    })

    expect(screen.getByText(/^\$0\.4213 of the/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    serveCost({ spend_usd: '0.5000000000' })
    await act(() => vi.advanceTimersByTimeAsync(RESULTS_POLL_MS))
    expect(await screen.findByText(/^\$0\.5000 of the/)).toBeInTheDocument()

    // Once it has the final cost it is quiet, so the scale-to-zero API can sleep.
    const requests = recordRequests()
    await act(() => vi.advanceTimersByTimeAsync(RESULTS_POLL_MS * 3))
    expect(requests).toEqual([])
  })
})
