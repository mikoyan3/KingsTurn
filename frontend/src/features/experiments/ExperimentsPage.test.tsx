import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { nth } from '@/test/nth.ts'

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

    expect(await rowOf('Baseline')).toEqual({
      Name: 'Baseline',
      Agents: 'GPT baseline, Claude baseline',
      Games: '6',
      'Spend / cap': '$0.4213 of $10.00',
      Status: 'Active',
    })
    expect(await rowOf('Harness v1 vs v2')).toMatchObject({ Games: '0', Status: 'New' })
  })

  it('opens an Experiment from the list', async () => {
    openExperiments()

    await userEvent.click(await screen.findByRole('link', { name: 'Baseline' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Baseline' })).toBeInTheDocument()
  })
})
