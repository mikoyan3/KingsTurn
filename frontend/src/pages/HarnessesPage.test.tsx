import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from '@/App.tsx'
import type { HarnessVersion } from '@/api/harnessVersions.ts'
import { v1, v2 } from '@/test/fixtures/harnessVersions.ts'

const idleQueue = {
  running: null,
  queued: 0,
  spend_usd: '0',
  stop_requested: false,
  held_reason: null,
}

type Handler = (init: RequestInit | undefined) => Response | Promise<Response>

/**
 * A faked API: `GET /api/harness-versions` answers with `versions`; `routes` answer other
 * `METHOD path` keys; the queue is idle and anything else is a healthy API.
 */
function stubApi(versions: HarnessVersion[] = [v1, v2], routes: Record<string, Handler> = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const route = routes[`${init?.method ?? 'GET'} ${url}`]
    if (route) return route(init)
    if (url === '/api/harness-versions') return Response.json(versions)
    if (url === '/api/queue') return Response.json(idleQueue)
    return Response.json({ status: 'ok', version: '1.0.0', environment: 'test' })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function openHarnesses() {
  window.history.pushState({}, '', '/harnesses')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

describe('Harnesses', () => {
  it('lists every Harness version with its change note and what it was made from', async () => {
    stubApi()

    openHarnesses()

    const list = await screen.findByRole('list', { name: 'Harness versions' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(
      within(items[1] as HTMLElement).getByRole('heading', { name: 'native-bare-v2' }),
    ).toBeInTheDocument()
    expect(items[1]).toHaveTextContent('Raised the Illegal move attempt limit from 3 to 5.')
    expect(items[1]).toHaveTextContent('Made from native-bare-v1 on 06-12-2026')
    expect(items[0]).toHaveTextContent('First version, 04-12-2026')
  })

  it('pre-fills the form from a version and suggests the next name', async () => {
    stubApi()
    const user = userEvent.setup()
    openHarnesses()

    await user.click(await screen.findByRole('button', { name: 'New version from native-bare-v2' }))

    const form = screen.getByRole('form', { name: 'New version from native-bare-v2' })
    expect(within(form).getByLabelText('Name')).toHaveValue('native-bare-v3')
    expect(within(form).getByLabelText('System prompt')).toHaveValue(v2.system_prompt)
    expect(within(form).getByLabelText('Turn message template')).toHaveValue(
      v2.turn_message_template,
    )
    expect(within(form).getByLabelText('Tool-call protocol')).toHaveValue('native')
    expect(within(form).getByLabelText('Tool set')).toHaveValue('bare')
    expect(within(form).getByLabelText('Temperature')).toHaveValue(1)
    expect(within(form).getByLabelText('Reasoning effort')).toHaveValue('')
    expect(within(form).getByLabelText('Illegal move attempts')).toHaveValue(5)
    expect(within(form).getByLabelText('What changed and why')).toHaveValue('')
  })

  it('does not save a new version without a change note', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    openHarnesses()
    await user.click(await screen.findByRole('button', { name: 'New version from native-bare-v2' }))

    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    expect(screen.getByLabelText('What changed and why')).toHaveAccessibleDescription(
      'Write what changed and why before saving.',
    )
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('saves the changed copy as a new version with its note', async () => {
    let sent: unknown
    stubApi([v1, v2], {
      'POST /api/harness-versions': (init) => {
        sent = JSON.parse(String(init?.body))
        return Response.json({ ...v2, id: 'new', name: 'native-bare-v3' }, { status: 201 })
      },
    })
    const user = userEvent.setup()
    openHarnesses()
    await user.click(await screen.findByRole('button', { name: 'New version from native-bare-v2' }))

    await user.clear(screen.getByLabelText('Temperature'))
    await user.type(screen.getByLabelText('Temperature'), '0.2')
    await user.type(screen.getByLabelText('What changed and why'), 'Steadier play?')
    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    expect(await screen.findByText('Saved native-bare-v3.')).toHaveRole('status')
    expect(sent).toEqual({
      name: 'native-bare-v3',
      system_prompt: v2.system_prompt,
      turn_message_template: v2.turn_message_template,
      no_tool_call_reminder: v2.no_tool_call_reminder,
      tool_set: v2.tool_set,
      tool_call_protocol: v2.tool_call_protocol,
      reasoning_effort: v2.reasoning_effort,
      turn_budget: v2.turn_budget,
      temperature: 0.2,
      based_on_id: v2.id,
      change_note: 'Steadier play?',
    })
  })

  it('shows why the API refused to save', async () => {
    stubApi([v1, v2], {
      'POST /api/harness-versions': () =>
        Response.json(
          { detail: "A Harness version named 'native-bare-v3' already exists" },
          { status: 409 },
        ),
    })
    const user = userEvent.setup()
    openHarnesses()
    await user.click(await screen.findByRole('button', { name: 'New version from native-bare-v2' }))

    await user.type(screen.getByLabelText('What changed and why'), 'Again.')
    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "A Harness version named 'native-bare-v3' already exists",
    )
  })

  it('previews the exact prompts of the edited draft for a sample position', async () => {
    let sent: unknown
    stubApi([v1, v2], {
      'POST /api/harness-versions/preview': (init) => {
        sent = JSON.parse(String(init?.body))
        return Response.json({
          fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
          system_prompt: 'You are playing chess.\n\nYou call tools by writing a tool call block',
          turn_message: 'Position (FEN): rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b',
          function_names: [],
        })
      },
    })
    const user = userEvent.setup()
    openHarnesses()
    await user.click(await screen.findByRole('button', { name: 'New version from native-bare-v2' }))

    await user.selectOptions(screen.getByLabelText('Tool-call protocol'), 'text')
    await user.click(screen.getByRole('button', { name: 'Preview' }))

    const shown = await screen.findByRole('region', { name: 'Preview' })
    expect(within(shown).getByLabelText('System prompt sent')).toHaveTextContent(
      'You call tools by writing a tool call block',
    )
    expect(within(shown).getByLabelText('Turn message sent')).toHaveTextContent(
      'Position (FEN): rnbqkbnr',
    )
    expect(shown).toHaveTextContent('No function definitions are sent under text')
    expect(sent).toMatchObject({ name: 'native-bare-v3', tool_call_protocol: 'text' })
  })

  it('offers each version as a JSON download', async () => {
    stubApi()

    openHarnesses()

    const link = await screen.findByRole('link', { name: 'Export native-bare-v1 as JSON' })
    expect(link).toHaveAttribute('href', `/api/harness-versions/${v1.id}/export`)
    expect(link).toHaveAttribute('download')
  })

  it('compares two versions side by side', async () => {
    stubApi([v1, v2], {
      [`GET /api/harness-versions/${v1.id}/diff/${v2.id}`]: () =>
        Response.json({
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
          settings: [
            { field: 'name', left: 'native-bare-v1', right: 'native-bare-v2', changed: true },
            { field: 'temperature', left: 1, right: 1, changed: false },
            { field: 'max_illegal_move_attempts', left: 3, right: 5, changed: true },
          ],
        }),
    })
    const user = userEvent.setup()
    openHarnesses()

    await user.selectOptions(await screen.findByLabelText('Compare'), v1.id)
    await user.selectOptions(screen.getByLabelText('with'), v2.id)

    const comparison = await screen.findByRole('region', {
      name: 'native-bare-v1 → native-bare-v2',
    })
    const prompt = within(comparison).getByRole('table', { name: 'System prompt' })
    const changedRow = within(prompt).getAllByRole('row')[2] as HTMLElement
    expect(
      within(changedRow)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['− Three illegal moves lose the game.', '+ Five illegal moves lose the game.'])
    expect(comparison).toHaveTextContent('Turn message template: unchanged')
    const settings = within(comparison).getByRole('table', { name: 'Settings' })
    const attempts = within(settings).getByRole('row', { name: /Illegal move attempts/ })
    expect(
      within(attempts)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['3', '5'])
  })

  it('names the field the API refused', async () => {
    stubApi([v1, v2], {
      'POST /api/harness-versions': () =>
        Response.json(
          {
            detail: [
              {
                loc: ['body', 'turn_budget', 'max_model_calls'],
                msg: 'Input should be greater than or equal to 1',
              },
            ],
          },
          { status: 422 },
        ),
    })
    const user = userEvent.setup()
    openHarnesses()
    await user.click(await screen.findByRole('button', { name: 'New version from native-bare-v2' }))

    await user.type(screen.getByLabelText('What changed and why'), 'No calls.')
    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'turn_budget.max_model_calls: Input should be greater than or equal to 1',
    )
  })

  it('hides a preview once the draft changes', async () => {
    stubApi([v1, v2], {
      'POST /api/harness-versions/preview': () =>
        Response.json({ fen: 'x', system_prompt: 'S', turn_message: 'T', function_names: [] }),
    })
    const user = userEvent.setup()
    openHarnesses()
    await user.click(await screen.findByRole('button', { name: 'New version from native-bare-v2' }))
    await user.click(screen.getByRole('button', { name: 'Preview' }))
    await screen.findByRole('region', { name: 'Preview' })

    await user.selectOptions(screen.getByLabelText('Tool-call protocol'), 'text')

    expect(screen.queryByRole('region', { name: 'Preview' })).not.toBeInTheDocument()
  })
})
