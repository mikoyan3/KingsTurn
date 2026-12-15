import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { baseline } from '@/test/fixtures/experiments.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { spending } from '@/test/fixtures/spending.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'

// The default handlers (`@/test/server.ts`) serve `spending` as `GET /api/spending`.
function openSpending() {
  window.history.pushState({}, '', '/spending')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
}

/** The text of each row of the bar list named `name`, as a screen reader gets it (no badges). */
async function barRows(name: string): Promise<string[]> {
  const list = await screen.findByRole('list', { name })
  return within(list)
    .getAllByRole('listitem')
    .map((item) => {
      const read = item.cloneNode(true) as HTMLElement
      read.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => {
        hidden.remove()
      })
      return read.textContent
    })
}

describe('Spending', () => {
  it('says what the page is for under its title', async () => {
    openSpending()

    expect(await screen.findByRole('heading', { level: 1, name: 'Spending' })).toBeInTheDocument()
    expect(screen.getByText('Where the credit went.')).toBeInTheDocument()
  })

  it('shows the global spend against the global spending cap and the price table version', async () => {
    openSpending()

    expect(await screen.findByText('$3.50 of the $60.00 spending cap (5.8%)')).toBeInTheDocument()
    expect(screen.getByText('Costs priced with price table v1')).toBeInTheDocument()
  })

  it('names the price tables older costs were priced with', async () => {
    server.use(
      http.get('/api/spending', () =>
        HttpResponse.json({ ...spending, recorded_price_table_versions: ['v0', 'v1'] }),
      ),
    )
    openSpending()

    expect(
      await screen.findByText('Costs priced with price table v1; earlier costs with v0'),
    ).toBeInTheDocument()
  })

  it('breaks the spend down by experiment, each against its own cap, in text', async () => {
    openSpending()

    expect(
      await screen.findByRole('heading', { level: 2, name: 'By experiment' }),
    ).toBeInTheDocument()
    expect(await barRows('Spend by experiment')).toEqual([
      'Baseline$3.50 of $10.00 (35.0%)',
      'Harness v1 vs v2$0.0001 of $5.00 (0.0%)',
    ])
    expect(screen.getByRole('link', { name: 'Baseline' })).toHaveAttribute(
      'href',
      `/experiments/${baseline.id}`,
    )
  })

  it('breaks the spend down by model: its share, the amount and the model calls, in text', async () => {
    openSpending()

    expect(await screen.findByRole('heading', { level: 2, name: 'By model' })).toBeInTheDocument()
    expect(await barRows('Spend by model')).toEqual([
      'gpt-test$2.25 (64.3%)1,200 model calls',
      'claude-test$1.25 (35.7%)800 model calls',
    ])
  })

  it('names a Lineup Model by its display name, its deployment name in a tooltip', async () => {
    const user = userEvent.setup()
    const gpt = {
      ...nth(spending.models, 0),
      model: 'gpt-4.1-mini',
      model_display_name: 'GPT-4.1 mini',
      model_short_name: 'GPT',
      model_calls: 1,
    }
    server.use(http.get('/api/spending', () => HttpResponse.json({ ...spending, models: [gpt] })))
    openSpending()

    expect(await barRows('Spend by model')).toEqual(['GPT-4.1 mini$2.25 (64.3%)1 model call'])

    await user.hover(screen.getByRole('button', { name: 'GPT-4.1 mini' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Deployment name: gpt-4.1-mini.')
  })

  it('warns when model calls had no price, so their cost is missing from the sums', async () => {
    server.use(
      http.get('/api/spending', () =>
        HttpResponse.json({
          ...spending,
          models: [
            { ...nth(spending.models, 0), unpriced_model_calls: 3 },
            { ...nth(spending.models, 1), unpriced_model_calls: 1 },
          ],
        }),
      ),
    )
    openSpending()

    const warning = await screen.findByRole('note')
    expect(warning).toHaveTextContent(
      '3 model calls of gpt-test had no price: their cost is not counted.',
    )
    expect(warning).toHaveTextContent(
      '1 model call of claude-test had no price: their cost is not counted.',
    )
  })

  it('has no warning when every model call had a price', async () => {
    openSpending()

    await screen.findByText('$3.50 of the $60.00 spending cap (5.8%)')
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('says when the spend could not be loaded', async () => {
    server.use(http.get('/api/spending', () => problem(503, 'no_database', 'No database.')))
    openSpending()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The spending could not be loaded')
    expect(alert).toHaveTextContent('Check that the API is running, then reload the page.')
  })

  it('says where to start when no experiment has spent anything', async () => {
    server.use(
      http.get('/api/spending', () =>
        HttpResponse.json({ ...spending, experiments: [], models: [] }),
      ),
    )
    openSpending()

    expect(await screen.findByText(/There are no experiments yet/)).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Spend by experiment' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create an experiment' })).toHaveAttribute(
      'href',
      '/experiments/new',
    )
    expect(screen.getByText('No model has played yet.')).toBeInTheDocument()
  })
})
