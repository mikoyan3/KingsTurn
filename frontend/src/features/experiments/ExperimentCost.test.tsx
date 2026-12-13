import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { baseline, baselineGames } from '@/test/fixtures/experiments.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { baselineCost } from '@/test/fixtures/spending.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'
import { tableRows } from '@/test/tableRows.ts'

// The default handlers (`@/test/server.ts`) serve `baselineCost` for `baseline`.
async function openCost() {
  window.history.pushState({}, '', `/experiments/${baseline.id}/cost`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
  await screen.findByRole('heading', { level: 2 })
  return queryClient
}

describe('the opened Cost tile', () => {
  it("shows the Experiment's spend against its cap and its cost per Move", async () => {
    await openCost()

    expect(
      await screen.findByText('$0.4213 spent of the $10.00 Spending cap (4.2%)'),
    ).toBeInTheDocument()
    expect(screen.getByText('79 Moves in 81 Turns · $0.0053 per Move')).toBeInTheDocument()
  })

  it('breaks the spend down by Agent, with each one’s cost per Move', async () => {
    await openCost()

    expect(await tableRows('Cost by Agent')).toEqual([
      {
        Agent: 'GPT baseline',
        Model: 'gpt-test',
        Spend: '$0.2120',
        Turns: '41',
        Moves: '40',
        'Cost per Move': '$0.0053',
      },
      {
        Agent: 'Claude baseline',
        Model: 'claude-test',
        Spend: '$0.2093',
        Turns: '40',
        Moves: '39',
        'Cost per Move': '$0.0054',
      },
    ])
  })

  it('breaks the spend down by Game in play order, a dash where nothing was played', async () => {
    await openCost()

    const rows = await tableRows('Cost by Game')
    expect(
      rows.map((row) => [row.Game, row.Status, row.Spend, row.Moves, row['Cost per Move']]),
    ).toEqual([
      ['Game 1', 'Finished', '$0.4213', '79', '$0.0053'],
      ['Game 2', 'Queued', '$0.0000', '0', '—'],
      ['Game 3', 'Queued', '$0.0000', '0', '—'],
    ])
    expect(screen.getByRole('link', { name: 'Game 1' })).toHaveAttribute(
      'href',
      `/games/${nth(baselineGames, 0).id}`,
    )
  })

  it('names the Agents of each Game by display name and setup', async () => {
    const named = {
      ...baseline,
      agents: baseline.agents.map((agent) => ({
        ...agent,
        name: `${agent.model} · ${agent.harness_version.name}`,
        model_display_name: `Plain ${agent.model}`,
      })),
    }
    server.use(http.get('/api/experiments/:id', () => HttpResponse.json(named)))
    await openCost()

    const [first] = await tableRows('Cost by Game')
    expect(first).toMatchObject({
      White: 'Plain gpt-test · baseline v1',
      Black: 'Plain claude-test · baseline v1',
    })
  })

  it('sorts Games with an unknown cost per Move last, cheapest first too', async () => {
    await openCost()
    const user = userEvent.setup()
    const table = await screen.findByRole('table', { name: 'Cost by Game' })

    // The first click sorts most expensive first; the second, cheapest first.
    await user.click(within(table).getByRole('button', { name: /Cost per Move/ }))
    await user.click(within(table).getByRole('button', { name: /Cost per Move/ }))

    expect((await tableRows('Cost by Game')).map((row) => row['Cost per Move'])).toEqual([
      '$0.0053',
      '—',
      '—',
    ])
  })

  it('says when model calls had no price, so the cost per Move is unknown', async () => {
    server.use(
      http.get('/api/experiments/:id/cost', () =>
        HttpResponse.json({ ...baselineCost, unpriced_model_calls: 2, cost_per_move_usd: null }),
      ),
    )
    await openCost()

    expect(
      await screen.findByText('2 model calls had no price: their cost is not counted.'),
    ).toBeInTheDocument()
    expect(screen.getByText('79 Moves in 81 Turns · — per Move')).toBeInTheDocument()
  })

  it('says it in the singular for one model call without a price', async () => {
    server.use(
      http.get('/api/experiments/:id/cost', () =>
        HttpResponse.json({ ...baselineCost, unpriced_model_calls: 1, cost_per_move_usd: null }),
      ),
    )
    await openCost()

    expect(
      await screen.findByText('1 model call had no price: its cost is not counted.'),
    ).toBeInTheDocument()
  })

  it('has its parts as headings below the title of the tile', async () => {
    await openCost()

    expect(await screen.findByRole('heading', { level: 3, name: 'By Agent' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'By Game' })).toBeInTheDocument()
  })

  it('says when the cost could not be loaded', async () => {
    server.use(
      http.get('/api/experiments/:id/cost', () => problem(503, 'no_database', 'No database.')),
    )
    await openCost()

    expect(await screen.findByRole('alert')).toHaveTextContent('The cost could not be loaded')
  })
})

describe('when the Experiment stops being active', () => {
  it('reads the cost once more, so the last Game’s Turns are counted', async () => {
    const queryClient = await openCost()
    expect(await screen.findByText(/^\$0\.4213 spent/)).toBeInTheDocument()

    // The last Game has ended: its final Turns are stored and the Experiment is idle. Only the
    // Experiment is read again here, as when its poll comes just before the cost's would have.
    server.use(
      http.get('/api/experiments/:id', () => HttpResponse.json({ ...baseline, status: 'idle' })),
      http.get('/api/experiments/:id/cost', () =>
        HttpResponse.json({ ...baselineCost, spend_usd: '0.5000000000' }),
      ),
    )
    await act(() =>
      queryClient.refetchQueries({ queryKey: ['experiments', baseline.id], exact: true }),
    )

    expect(await screen.findByText(/^\$0\.5000 spent/)).toBeInTheDocument()
  })
})
