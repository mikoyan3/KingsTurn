import { QueryClient } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { baseline } from '@/test/fixtures/experiments.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { spending } from '@/test/fixtures/spending.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'
import { tableRows } from '@/test/tableRows.ts'

// The default handlers (`@/test/server.ts`) serve `spending` as `GET /api/spending`.
function openSpending() {
  window.history.pushState({}, '', '/spending')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
}

describe('Spending', () => {
  it('shows the global spend against the global Spending cap and the Price table version', async () => {
    openSpending()

    expect(
      await screen.findByText('$3.50 spent of the $60.00 global Spending cap (5.8%)'),
    ).toBeInTheDocument()
    expect(screen.getByText('Costs priced with Price table v1')).toBeInTheDocument()
  })

  it('breaks the spend down by Experiment, each against its own cap', async () => {
    openSpending()

    expect(await tableRows('Spend by Experiment')).toEqual([
      { Experiment: 'Baseline', Spend: '$3.50', 'Spending cap': '$10.00', 'Of cap': '35.0%' },
      {
        Experiment: 'Harness v1 vs v2',
        Spend: '$0.0001',
        'Spending cap': '$5.00',
        'Of cap': '0.0%',
      },
    ])
    expect(screen.getByRole('link', { name: 'Baseline' })).toHaveAttribute(
      'href',
      `/experiments/${baseline.id}`,
    )
  })

  it('breaks the spend down by Model, with its share of the total', async () => {
    openSpending()

    expect(await tableRows('Spend by Model')).toEqual([
      { Model: 'gpt-test', Spend: '$2.25', 'Model calls': '1,200', 'Share of spend': '64.3%' },
      { Model: 'claude-test', Spend: '$1.25', 'Model calls': '800', 'Share of spend': '35.7%' },
    ])
  })

  it('names a Lineup Model by its display name, its deployment name in a tooltip', async () => {
    const user = userEvent.setup()
    const gpt = {
      ...nth(spending.models, 0),
      model: 'gpt-4.1-mini',
      model_display_name: 'GPT-4.1 mini',
      model_short_name: 'GPT',
      unpriced_model_calls: 3,
    }
    server.use(http.get('/api/spending', () => HttpResponse.json({ ...spending, models: [gpt] })))
    openSpending()

    expect((await tableRows('Spend by Model'))[0]).toMatchObject({ Model: 'GPT-4.1 mini' })
    expect(
      screen.getByText('3 model calls of GPT-4.1 mini had no price: their cost is not counted.'),
    ).toBeInTheDocument()

    await user.hover(screen.getByRole('button', { name: 'GPT-4.1 mini' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Deployment name: gpt-4.1-mini.')
  })

  it('says when model calls had no price, so their cost is missing from the sums', async () => {
    server.use(
      http.get('/api/spending', () =>
        HttpResponse.json({
          ...spending,
          models: [{ ...nth(spending.models, 0), unpriced_model_calls: 3 }],
        }),
      ),
    )
    openSpending()

    expect(
      await screen.findByText('3 model calls of gpt-test had no price: their cost is not counted.'),
    ).toBeInTheDocument()
  })

  it('says when the spend could not be loaded', async () => {
    server.use(http.get('/api/spending', () => problem(503, 'no_database', 'No database.')))
    openSpending()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The spending could not be loaded')
    expect(alert).toHaveTextContent('Check that the API is running, then reload the page.')
  })

  it('says where to start when no Experiment has spent anything', async () => {
    server.use(http.get('/api/spending', () => HttpResponse.json({ ...spending, experiments: [] })))
    openSpending()

    expect(await screen.findByText(/There are no Experiments yet/)).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Spend by Experiment' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create an Experiment' })).toHaveAttribute(
      'href',
      '/experiments/new',
    )
  })
})
