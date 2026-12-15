import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { problem } from '@/test/fixtures/problems.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'

// The default handlers (`@/test/server.ts`) serve `baseline` and `fresh` as the Experiments.
function openExperiments() {
  window.history.pushState({}, '', '/experiments')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

/** The cells of the table row of `name`, by column header. */
async function rowOf(name: string): Promise<Record<string, string>> {
  const table = await screen.findByRole('table', { name: 'Experiments' })
  const headers = within(table)
    .getAllByRole('columnheader')
    .map((header) => header.textContent)
  const row = within(table).getByRole('rowheader', { name }).closest('tr')
  if (row === null) throw new Error(`No table row for ${name}`)
  const cells = [within(row).getByRole('rowheader'), ...within(row).getAllByRole('cell')].map(
    (cell) => cell.textContent,
  )
  return Object.fromEntries(headers.map((header, i) => [header, nth(cells, i)]))
}

describe('Experiments', () => {
  it('lists each Experiment with its Agents, Game count, spend against its cap and status', async () => {
    openExperiments()

    expect(await rowOf('Baseline')).toMatchObject({
      Name: 'Baseline',
      Games: '6',
      'Spend / cap': '$0.4213 of $10.00',
      Status: 'Active',
    })
    expect(await rowOf('Harness v1 vs v2')).toMatchObject({ Games: '0', Status: 'New' })
  })

  it('shows each Agent as its Model and AI setup', async () => {
    openExperiments()

    const table = await screen.findByRole('table', { name: 'Experiments' })
    const row = within(table).getByRole('rowheader', { name: 'Baseline' }).closest('tr')
    if (row === null) throw new Error('No table row for Baseline')
    const agents = within(row).getByRole('list', { name: 'Agents of Baseline' })

    expect(
      within(agents)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['gpt-test · baseline v1', 'claude-test · baseline v1'])
  })

  it('offers a new experiment as the main button beside the title', async () => {
    openExperiments()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Experiments' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'New experiment' })).toHaveAttribute(
      'href',
      '/experiments/new',
    )
  })

  it('says where to start when there are no experiments', async () => {
    server.use(http.get('/api/experiments', () => HttpResponse.json([])))
    openExperiments()

    expect(await screen.findByText(/There are no experiments yet\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create an experiment' })).toHaveAttribute(
      'href',
      '/experiments/new',
    )
  })

  it('says what to do next when the Experiments cannot be loaded', async () => {
    server.use(http.get('/api/experiments', () => problem(503, 'no_database', 'No database.')))
    openExperiments()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The experiments could not be loaded')
    expect(alert).toHaveTextContent('Check that the API is running, then reload the page.')
  })

  it('opens an Experiment from the list', async () => {
    openExperiments()

    await userEvent.click(await screen.findByRole('link', { name: 'Baseline' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Baseline' })).toBeInTheDocument()
  })
})
