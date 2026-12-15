import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay } from 'msw'
import { http, HttpResponse } from 'msw/http'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import { v1, v2 } from '@/test/fixtures/harnessVersions.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'

// A Radix Switch in a form watches its size, which jsdom cannot: one test opens the form.
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      unobserve = vi.fn()
      disconnect = vi.fn()
    },
  )
  return () => vi.unstubAllGlobals()
})

// The AI setups page at `/harnesses` (research design §33.10): the list and the comparison. The form
// has an address of its own (HarnessFormPage.test.tsx). The default handlers serve `v1` and `v2`.
function openHarnesses() {
  window.history.pushState({}, '', '/harnesses')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

describe('AI setups list', () => {
  it('lists every Harness version with its change note and what it was made from', async () => {
    openHarnesses()

    const list = await screen.findByRole('list', { name: 'AI setups' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(
      within(nth(items, 1)).getByRole('heading', { name: 'native-bare-v2' }),
    ).toBeInTheDocument()
    expect(nth(items, 1)).toHaveTextContent('Raised the Illegal move attempt limit from 3 to 5.')
    expect(nth(items, 1)).toHaveTextContent('Made from native-bare-v1 on 06-12-2026')
    expect(nth(items, 0)).toHaveTextContent('First version, 04-12-2026')
  })

  it('has "New AI setup" as its main button at the title', async () => {
    openHarnesses()

    const title = await screen.findByRole('heading', { level: 1, name: 'AI setups' })
    const newSetup = screen.getByRole('link', { name: 'New AI setup' })
    expect(newSetup).toHaveAttribute('href', '/harnesses/new')
    expect(title.parentElement).toContainElement(newSetup)
  })

  it('leads "New version from this" to the form at an address of its own', async () => {
    const user = userEvent.setup()
    openHarnesses()

    const newVersion = await screen.findByRole('link', {
      name: 'New version from this (native-bare-v2)',
    })
    expect(newVersion).toHaveAttribute('href', `/harnesses/new?from=${v2.id}`)
    await user.click(newVersion)

    expect(
      await screen.findByRole('form', { name: 'New version from native-bare-v2' }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/harnesses/new')
  })

  it('says so when there are no AI setups', async () => {
    server.use(http.get('/api/harness-versions', () => HttpResponse.json([])))
    openHarnesses()

    expect(await screen.findByText('There are no AI setups yet.', { exact: false })).toHaveRole(
      'status',
    )
    expect(screen.queryByRole('list', { name: 'AI setups' })).not.toBeInTheDocument()
  })

  it('keeps the visible text of each version action in its accessible name', async () => {
    openHarnesses()

    const newVersion = await screen.findByRole('link', {
      name: 'New version from this (native-bare-v2)',
    })
    expect(newVersion).toHaveAccessibleName(/^New version from this/)
    const exportLink = screen.getByRole('link', { name: 'Export JSON (native-bare-v1)' })
    expect(exportLink).toHaveAccessibleName(/^Export JSON/)
  })

  it('names the Tools of a custom choice in the list of versions', async () => {
    server.use(
      http.get('/api/harness-versions', () =>
        HttpResponse.json([v1, { ...v2, tool_set: 'custom', tools: ['submit_move', 'try_move'] }]),
      ),
    )
    openHarnesses()

    const list = await screen.findByRole('list', { name: 'AI setups' })
    const [first, second] = within(list).getAllByRole('listitem')
    expect(first).toHaveTextContent('Tool set bare')
    expect(second).toHaveTextContent('Custom tools: Play a move, Test a move')
  })

  it('offers each version as a JSON download', async () => {
    openHarnesses()

    const link = await screen.findByRole('link', { name: 'Export JSON (native-bare-v1)' })
    expect(link).toHaveAttribute('href', `/api/harness-versions/${v1.id}/export`)
    expect(link).toHaveAttribute('download')
  })

  it('compares two versions side by side', async () => {
    server.use(
      http.get(`/api/harness-versions/${v1.id}/diff/${v2.id}`, () =>
        HttpResponse.json({
          left: v1,
          right: v2,
          texts: [
            {
              field: 'system_prompt',
              changed: true,
              rows: [
                { kind: 'same', left: 'You are playing chess.', right: 'You are playing chess.' },
                {
                  kind: 'changed',
                  left: 'Three illegal moves lose the game.',
                  right: 'Five illegal moves lose the game.',
                },
              ],
            },
            { field: 'turn_message_template', changed: false, rows: [] },
          ],
          tools: [
            { name: 'submit_move', left: true, right: true, changed: false },
            { name: 'get_board', left: true, right: false, changed: true },
            { name: 'try_move', left: false, right: true, changed: true },
          ],
          settings: [
            { field: 'name', left: 'native-bare-v1', right: 'native-bare-v2', changed: true },
            { field: 'temperature', left: 1, right: 1, changed: false },
            { field: 'max_illegal_move_attempts', left: 3, right: 5, changed: true },
          ],
        }),
      ),
    )
    const user = userEvent.setup()
    openHarnesses()

    await user.selectOptions(await screen.findByLabelText('Compare'), v1.id)
    await user.selectOptions(screen.getByLabelText('with'), v2.id)

    const comparison = await screen.findByRole('region', {
      name: 'native-bare-v1 → native-bare-v2',
    })
    const prompt = within(comparison).getByRole('table', { name: 'System prompt' })
    const changedRow = nth(within(prompt).getAllByRole('row'), 2)
    expect(
      within(changedRow)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['− Three illegal moves lose the game.', '+ Five illegal moves lose the game.'])
    expect(comparison).toHaveTextContent('Turn message template: unchanged')
    const tools = within(comparison).getByRole('table', { name: 'Tools' })
    expect(
      within(tools)
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.textContent),
    ).toEqual([
      'Play a moveofferedoffered',
      'See the board (changed)offerednot offered',
      'Test a move (changed)not offeredoffered',
    ])
    const settings = within(comparison).getByRole('table', { name: 'Settings' })
    const attempts = within(settings).getByRole('row', { name: /Illegal move attempts/ })
    expect(
      within(attempts)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['3', '5'])
  })

  it('compares the Explanation setting in words', async () => {
    const explained = { ...v2, explanation_sentence_version: 1, tool_call_protocol: 'text' }
    server.use(
      http.get(`/api/harness-versions/${v1.id}/diff/${v2.id}`, () =>
        HttpResponse.json({
          left: v1,
          right: explained,
          texts: [],
          tools: [],
          settings: [
            { field: 'explanation_sentence_version', left: null, right: 1, changed: true },
          ],
        }),
      ),
    )
    const user = userEvent.setup()
    openHarnesses()

    await user.selectOptions(await screen.findByLabelText('Compare'), v1.id)
    await user.selectOptions(screen.getByLabelText('with'), v2.id)

    const settings = await screen.findByRole('table', { name: 'Settings' })
    const row = within(settings).getByRole('row', { name: /Explanation/ })
    expect(
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['not asked', 'asked with sentence 1'])
  })

  it('shows that the comparison is loading', async () => {
    server.use(
      http.get(`/api/harness-versions/${v1.id}/diff/${v2.id}`, async () => {
        await delay('infinite')
        return HttpResponse.json(null)
      }),
    )
    const user = userEvent.setup()
    openHarnesses()

    await user.selectOptions(await screen.findByLabelText('Compare'), v1.id)
    await user.selectOptions(screen.getByLabelText('with'), v2.id)

    expect(await screen.findByText('Loading the comparison…')).toHaveRole('status')
  })
})
