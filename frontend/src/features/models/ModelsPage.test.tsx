import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { lineup } from '@/test/fixtures/models.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'
import type { Model } from './api.ts'

// The default handlers (`@/test/server.ts`) serve `lineup` as `GET /api/models`.
function openModels() {
  window.history.pushState({}, '', '/models')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

/** The cells of the table row of `deployment`, by column header. */
async function rowOf(deployment: string): Promise<Record<string, string>> {
  const table = await screen.findByRole('table', { name: 'Model lineup' })
  const headers = within(table)
    .getAllByRole('columnheader')
    .map((header) => header.textContent)
  const rowHeader = within(table).getByRole('rowheader', { name: deployment })
  const row = rowHeader.closest('tr')
  if (row === null) throw new Error(`No table row for ${deployment}`)
  const cells = [within(row).getByRole('rowheader'), ...within(row).getAllByRole('cell')].map(
    (cell) => cell.textContent,
  )
  return Object.fromEntries(headers.map((header, i) => [header, nth(cells, i)]))
}

describe('Models', () => {
  it('lists every Model of the lineup that the API serves', async () => {
    openModels()

    const table = await screen.findByRole('table', { name: 'Model lineup' })
    const rowHeaders = within(table).getAllByRole('rowheader')
    expect(rowHeaders.map((header) => header.textContent)).toEqual(['gpt-4.1-mini', 'gpt-oss-120b'])
  })

  it('shows what each Model is, its model-access check result and its unverified price', async () => {
    openModels()

    expect(await rowOf('gpt-oss-120b')).toEqual({
      Model: 'gpt-oss-120b',
      Family: 'OpenAI',
      Tier: '2',
      Reasoning: 'Yes',
      'How it asks for Tools': 'native, text',
      'Last check': 'Reachable, native tool calls work (03-12-2026)',
      'Price per 1M tokens (in / out)': '$0.15 / $0.60 Price table v1, unverified',
    })
  })

  it('says when a Model was never checked, failed the check, or has no price', async () => {
    const unchecked: Model = { ...nth(lineup, 0), deployment: 'new-model', access_check: null }
    const unreachable: Model = {
      ...nth(lineup, 0),
      deployment: 'gone-model',
      access_check: { checked_on: '2026-12-03', reachable: false, native_tool_calls: false },
      price: null,
    }
    const textOnly: Model = {
      ...nth(lineup, 1),
      deployment: 'text-model',
      protocols: ['text'],
      access_check: { checked_on: '2026-12-03', reachable: true, native_tool_calls: false },
      price: {
        price_table_version: 'v2',
        verified: true,
        input_per_million: '1.10',
        output_per_million: '4.40',
        reasoning_per_million: '8.00',
      },
    }
    server.use(http.get('/api/models', () => HttpResponse.json([unchecked, unreachable, textOnly])))
    openModels()

    expect((await rowOf('new-model'))['Last check']).toBe('Not checked')
    expect(await rowOf('gone-model')).toMatchObject({
      'Last check': 'Not reachable (03-12-2026)',
      'Price per 1M tokens (in / out)': 'No price: its costs are unknown',
    })
    expect(await rowOf('text-model')).toMatchObject({
      'Last check': 'Reachable, no native tool calls (03-12-2026)',
      'Price per 1M tokens (in / out)': '$1.10 / $4.40, reasoning $8.00 Price table v2',
    })
  })

  it('says how many Tools a Model may be offered under native, when that is limited', async () => {
    const llama: Model = { ...nth(lineup, 0), deployment: 'llama', max_native_tools: 1 }
    const several: Model = { ...nth(lineup, 0), deployment: 'several', max_native_tools: 3 }
    server.use(http.get('/api/models', () => HttpResponse.json([llama, several])))
    openModels()

    expect((await rowOf('llama'))['How it asks for Tools']).toBe('native (one Tool at most), text')
    expect((await rowOf('several'))['How it asks for Tools']).toBe('native (3 Tools at most), text')
  })

  it('names the exact term behind a plain column heading when it is reached by keyboard', async () => {
    const user = userEvent.setup()
    openModels()
    const table = await screen.findByRole('table', { name: 'Model lineup' })
    const protocol = within(table).getByRole('button', { name: 'How it asks for Tools' })
    const check = within(table).getByRole('button', { name: 'Last check' })

    await user.click(within(table).getByRole('button', { name: 'Tier' }))
    await user.tab()
    expect(protocol).toHaveFocus()
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Tool-call protocol.')

    await user.tab()
    expect(check).toHaveFocus()
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Model-access check.')
  })

  it('sorts the lineup by Tier, highest first, then lowest first', async () => {
    const user = userEvent.setup()
    openModels()
    const table = await screen.findByRole('table', { name: 'Model lineup' })
    const deployments = () =>
      within(table)
        .getAllByRole('rowheader')
        .map((header) => header.textContent)

    await user.click(within(table).getByRole('button', { name: 'Tier' }))
    expect(within(table).getByRole('columnheader', { name: 'Tier' })).toHaveAttribute(
      'aria-sort',
      'descending',
    )
    expect(deployments()).toEqual(['gpt-oss-120b', 'gpt-4.1-mini'])

    await user.click(within(table).getByRole('button', { name: 'Tier' }))
    expect(within(table).getByRole('columnheader', { name: 'Tier' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    )
    expect(deployments()).toEqual(['gpt-4.1-mini', 'gpt-oss-120b'])
  })

  it('says so when the lineup cannot be loaded', async () => {
    server.use(
      http.get('/api/models', () => problem(500, 'internal_error', 'Something went wrong.')),
    )
    openModels()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The Model lineup could not be loaded. Check that the API is running, then reload the page.',
    )
  })
})
