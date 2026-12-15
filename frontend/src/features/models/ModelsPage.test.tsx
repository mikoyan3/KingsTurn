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

/** The card of the Model shown as `name` (research design §33.18). */
async function cardOf(name: string): Promise<HTMLElement> {
  return screen.findByRole('article', { name })
}

/** The card's key–value rows, by key. */
function rowsOf(card: HTMLElement): Record<string, string> {
  const keys = within(card).getAllByRole('term')
  const values = within(card).getAllByRole('definition')
  return Object.fromEntries(keys.map((key, i) => [key.textContent, nth(values, i).textContent]))
}

describe('Models', () => {
  it('says what the page is for under its title', async () => {
    openModels()

    expect(await screen.findByRole('heading', { level: 1, name: 'Models' })).toBeInTheDocument()
    expect(
      screen.getByText(
        'The models KingsTurn can play, what they cost, and whether they answered the last check.',
      ),
    ).toBeInTheDocument()
  })

  it('shows one card per Model of the lineup, named by its display name', async () => {
    openModels()

    const cards = within(await screen.findByRole('list', { name: 'Models' })).getAllByRole(
      'article',
    )
    expect(
      cards.map((card) => within(card).getByRole('heading', { level: 3 }).textContent),
    ).toEqual(['GPT-4.1 mini', 'GPT-OSS 120B'])
  })

  it('says what each Model is, how it asks for tools, its last check, its price and its deployment', async () => {
    openModels()

    const card = await cardOf('GPT-OSS 120B')
    expect(within(card).getByText('Reasoning · tier 2 · OpenAI')).toBeInTheDocument()
    expect(rowsOf(card)).toEqual({
      'How it asks for tools': 'native, text',
      'Last check': 'Reachable, native tool calls work (03-12-2026)',
      'Price per 1M tokens (in / out)': '$0.15 / $0.60 price table v1, unverified',
    })
    expect(within(card).getByText('Deployment:').parentElement).toHaveTextContent(
      'Deployment: gpt-oss-120b',
    )
    expect(
      within(await cardOf('GPT-4.1 mini')).getByText('Non-reasoning · tier 1 · OpenAI'),
    ).toBeInTheDocument()
  })

  it('says when a Model was never checked, failed the check, or has no price', async () => {
    const unchecked: Model = { ...nth(lineup, 0), display_name: 'New', access_check: null }
    const unreachable: Model = {
      ...nth(lineup, 0),
      display_name: 'Gone',
      access_check: { checked_on: '2026-12-03', reachable: false, native_tool_calls: false },
      price: null,
    }
    const textOnly: Model = {
      ...nth(lineup, 1),
      display_name: 'Text',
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

    expect(rowsOf(await cardOf('New'))['Last check']).toBe('Not checked')
    expect(rowsOf(await cardOf('Gone'))).toMatchObject({
      'Last check': 'Not reachable (03-12-2026)',
      'Price per 1M tokens (in / out)': 'No price: its costs are unknown',
    })
    expect(rowsOf(await cardOf('Text'))).toMatchObject({
      'How it asks for tools': 'text',
      'Last check': 'Reachable, no native tool calls (03-12-2026)',
      'Price per 1M tokens (in / out)': '$1.10 / $4.40, reasoning $8.00 price table v2',
    })
  })

  it('says how many tools a Model may be offered under native, when that is limited', async () => {
    const llama: Model = { ...nth(lineup, 0), display_name: 'Llama', max_native_tools: 1 }
    const several: Model = { ...nth(lineup, 0), display_name: 'Several', max_native_tools: 3 }
    server.use(http.get('/api/models', () => HttpResponse.json([llama, several])))
    openModels()

    expect(rowsOf(await cardOf('Llama'))['How it asks for tools']).toBe(
      'native (one tool at most), text',
    )
    expect(rowsOf(await cardOf('Several'))['How it asks for tools']).toBe(
      'native (3 tools at most), text',
    )
  })

  it('names the exact term behind a plain key when it is reached by keyboard', async () => {
    const user = userEvent.setup()
    openModels()
    const card = await cardOf('GPT-4.1 mini')

    // Tab from the page's start until the focus enters the card; the card's first stop is the key.
    for (let stops = 0; stops < 40 && !card.contains(document.activeElement); stops++) {
      await user.tab()
    }
    expect(within(card).getByRole('button', { name: 'How it asks for tools' })).toHaveFocus()
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Tool-call protocol.')

    await user.tab()
    expect(within(card).getByRole('button', { name: 'Last check' })).toHaveFocus()
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Model-access check.')
  })

  it('says so when the lineup has no Models', async () => {
    server.use(http.get('/api/models', () => HttpResponse.json([])))
    openModels()

    expect(await screen.findByText(/The lineup has no models\./)).toBeInTheDocument()
  })

  it('says so when the lineup cannot be loaded', async () => {
    server.use(
      http.get('/api/models', () => problem(500, 'internal_error', 'Something went wrong.')),
    )
    openModels()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The model lineup could not be loaded. Check that the API is running, then reload the page.',
    )
  })
})
