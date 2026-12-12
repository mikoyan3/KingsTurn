import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay } from 'msw'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { v1, v2 } from '@/test/fixtures/harnessVersions.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { nth } from '@/test/nth.ts'
import { recordRequests, server } from '@/test/server.ts'

// The default handlers (`@/test/server.ts`) serve `v1` and `v2` as the Harness versions.
function openHarnesses() {
  window.history.pushState({}, '', '/harnesses')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

describe('Harnesses', () => {
  it('lists every Harness version with its change note and what it was made from', async () => {
    openHarnesses()

    const list = await screen.findByRole('list', { name: 'Harness versions' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(
      within(nth(items, 1)).getByRole('heading', { name: 'native-bare-v2' }),
    ).toBeInTheDocument()
    expect(nth(items, 1)).toHaveTextContent('Raised the Illegal move attempt limit from 3 to 5.')
    expect(nth(items, 1)).toHaveTextContent('Made from native-bare-v1 on 06-12-2026')
    expect(nth(items, 0)).toHaveTextContent('First version, 04-12-2026')
  })

  it('says so when there are no Harness versions', async () => {
    server.use(http.get('/api/harness-versions', () => HttpResponse.json([])))
    openHarnesses()

    expect(
      await screen.findByText('There are no Harness versions yet.', { exact: false }),
    ).toHaveRole('status')
    expect(screen.queryByRole('list', { name: 'Harness versions' })).not.toBeInTheDocument()
  })

  it('keeps the visible text of each version action in its accessible name', async () => {
    openHarnesses()

    const newVersion = await screen.findByRole('button', {
      name: 'New version from this (native-bare-v2)',
    })
    expect(newVersion).toHaveAccessibleName(/^New version from this/)
    const exportLink = screen.getByRole('link', { name: 'Export JSON (native-bare-v1)' })
    expect(exportLink).toHaveAccessibleName(/^Export JSON/)
  })

  it('pre-fills the form from a version and suggests the next name', async () => {
    const user = userEvent.setup()
    openHarnesses()

    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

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

  it('offers the Tool sets the API serves, in its order', async () => {
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

    const select = screen.getByLabelText('Tool set')
    await within(select).findByRole('option', { name: 'scouting' })
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['bare', 'observe', 'scouting'])
  })

  it("keeps the draft's Tool set and says so while the Tool sets load", async () => {
    server.use(
      http.get('/api/tool-sets', async () => {
        await delay('infinite')
        return HttpResponse.json(null)
      }),
    )
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

    expect(screen.getByLabelText('Tool set')).toHaveValue('bare')
    expect(screen.getByText('Loading the Tool sets…')).toHaveRole('status')
  })

  it("keeps the draft's Tool set and shows why when the Tool sets fail to load", async () => {
    server.use(http.get('/api/tool-sets', () => problem(500, 'internal_error', 'Unexpected error')))
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The Tool sets could not be loaded: Something went wrong on the server.',
    )
    expect(screen.getByLabelText('Tool set')).toHaveValue('bare')
  })

  it('lists the Tools of the chosen Tool set', async () => {
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )
    await screen.findByRole('option', { name: 'scouting' })

    await user.selectOptions(screen.getByLabelText('Tool set'), 'scouting')

    const tools = screen.getByRole('list', { name: 'Tools of scouting' })
    expect(
      within(tools)
        .getAllByRole('listitem')
        .map((tool) => tool.textContent),
    ).toEqual(['submit_move: Submit your chess move.', 'scout_square: Describe one square.'])
  })

  it('keeps a Tool set that is no longer served and says that it cannot be saved', async () => {
    server.use(
      http.get('/api/harness-versions', () => HttpResponse.json([{ ...v1, tool_set: 'retired' }])),
    )
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v1)' }),
    )
    await screen.findByRole('option', { name: 'scouting' })

    const select = screen.getByLabelText('Tool set')
    expect(select).toHaveValue('retired')
    expect(select).toHaveAccessibleDescription(
      'The Tool set retired is no longer served. Choose another to save this version.',
    )
  })

  it('does not save a new version without a change note', async () => {
    const requests = recordRequests()
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    expect(screen.getByLabelText('What changed and why')).toHaveAccessibleDescription(
      'Write what changed and why before saving.',
    )
    expect(requests.filter((request) => request.startsWith('POST '))).toEqual([])
  })

  it('refuses an empty Turn budget limit instead of saving it as 0', async () => {
    const requests = recordRequests()
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

    await user.clear(screen.getByLabelText('Model calls'))
    await user.type(screen.getByLabelText('What changed and why'), 'Fewer model calls.')
    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    const modelCalls = screen.getByLabelText('Model calls')
    expect(modelCalls).toBeInvalid()
    expect(modelCalls).toHaveAccessibleDescription('Enter a whole number of at least 1.')
    expect(screen.getByLabelText('Note characters')).toBeValid()
    expect(requests.filter((request) => request.startsWith('POST '))).toEqual([])
  })

  it('saves the changed copy as a new version with its note', async () => {
    let sent: unknown
    server.use(
      http.post('/api/harness-versions', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json(
          { ...v2, id: '00000000-0000-4000-8000-000000000103', name: 'native-bare-v3' },
          { status: 201 },
        )
      }),
    )
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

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
    server.use(
      http.post('/api/harness-versions', () =>
        problem(
          409,
          'harness_version_name_taken',
          "A Harness version named 'native-bare-v3' already exists",
        ),
      ),
    )
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

    await user.type(screen.getByLabelText('What changed and why'), 'Again.')
    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Another Harness version already has this name. Choose another name.',
    )
  })

  it('previews the exact prompts of the edited draft for a sample position', async () => {
    let sent: unknown
    server.use(
      http.post('/api/harness-versions/preview', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json({
          fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
          system_prompt: 'You are playing chess.\n\nYou call tools by writing a tool call block',
          turn_message: 'Position (FEN): rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b',
          function_names: [],
        })
      }),
    )
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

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
    const settings = within(comparison).getByRole('table', { name: 'Settings' })
    const attempts = within(settings).getByRole('row', { name: /Illegal move attempts/ })
    expect(
      within(attempts)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['3', '5'])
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

  it('names the field the API refused', async () => {
    server.use(
      http.post('/api/harness-versions', () =>
        problem(422, 'validation_failed', '1 field is not valid.', [
          {
            loc: ['body', 'turn_budget', 'max_model_calls'],
            msg: 'Input should be greater than or equal to 1',
            type: 'greater_than_equal',
          },
        ]),
      ),
    )
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

    await user.type(screen.getByLabelText('What changed and why'), 'No calls.')
    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Check these fields: turn_budget.max_model_calls: Input should be greater than or equal to 1',
    )
  })

  it('asks for a name without tabs or line breaks before sending', async () => {
    const requests = recordRequests()
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )
    const name = screen.getByLabelText('Name')
    await user.clear(name)
    await user.click(name)
    await user.paste('steady\tv1')
    await user.type(screen.getByLabelText('What changed and why'), 'Renamed.')

    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    expect(name).toBeInvalid()
    expect(name).toHaveAccessibleDescription('Write the name on one line, without tabs.')
    expect(requests).not.toContain('POST /api/harness-versions')
  })

  it('shows the message of a field the API refused at that field', async () => {
    server.use(
      http.post('/api/harness-versions', () =>
        problem(422, 'validation_failed', '1 field is not valid.', [
          {
            loc: ['body', 'system_prompt'],
            msg: 'String should have at most 16000 characters',
            type: 'string_too_long',
          },
        ]),
      ),
    )
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

    await user.type(screen.getByLabelText('What changed and why'), 'Longer prompt.')
    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    await screen.findByRole('alert')
    const prompt = screen.getByLabelText('System prompt')
    expect(prompt).toHaveAccessibleDescription('String should have at most 16000 characters')
    expect(prompt).toBeInvalid()
    expect(screen.getByLabelText('Turn message template')).toBeValid()
  })

  it('limits each text field to the length the API accepts', async () => {
    const user = userEvent.setup()
    openHarnesses()

    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

    const form = screen.getByRole('form', { name: 'New version from native-bare-v2' })
    const maxLength = (label: string) =>
      within(form).getByLabelText(label).getAttribute('maxlength')
    expect(maxLength('Name')).toBe('200')
    expect(maxLength('System prompt')).toBe('16000')
    expect(maxLength('Turn message template')).toBe('4000')
    expect(maxLength('Reminder when no tool is called')).toBe('1000')
    expect(maxLength('What changed and why')).toBe('2000')
  })

  it('hides a preview once the draft changes', async () => {
    server.use(
      http.post('/api/harness-versions/preview', () =>
        HttpResponse.json({ fen: 'x', system_prompt: 'S', turn_message: 'T', function_names: [] }),
      ),
    )
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )
    await user.click(screen.getByRole('button', { name: 'Preview' }))
    await screen.findByRole('region', { name: 'Preview' })

    await user.selectOptions(screen.getByLabelText('Tool-call protocol'), 'text')

    expect(screen.queryByRole('region', { name: 'Preview' })).not.toBeInTheDocument()
  })
})
