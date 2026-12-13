import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay } from 'msw'
import { http, HttpResponse } from 'msw/http'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import { v1, v2 } from '@/test/fixtures/harnessVersions.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { nth } from '@/test/nth.ts'
import { recordRequests, server } from '@/test/server.ts'

// A Radix Switch in a form watches its size, which jsdom cannot. Only here: Recharts draws nothing in
// tests when there is a ResizeObserver that never reports.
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

// The default handlers (`@/test/server.ts`) serve `v1` and `v2` as the Harness versions.
function openHarnesses() {
  window.history.pushState({}, '', '/harnesses')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

describe('Harnesses', () => {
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
    expect(await within(form).findByLabelText('Start from a preset')).toHaveValue('bare')
    expect(within(form).getByLabelText('Temperature')).toHaveValue(1)
    expect(within(form).getByLabelText('Reasoning effort')).toHaveValue('')
    expect(within(form).getByLabelText('Illegal move attempts')).toHaveValue(5)
    expect(within(form).getByLabelText('What changed and why')).toHaveValue('')
  })

  /** Opens "New version from this" of `name` and waits for its Tools. */
  async function openForm(name: string) {
    const user = userEvent.setup()
    openHarnesses()
    await user.click(await screen.findByRole('button', { name: `New version from this (${name})` }))
    return { user, tools: await screen.findByRole('list', { name: 'Tools' }) }
  }

  /** The label of each of these switches. */
  const labels = (switches: HTMLElement[]) =>
    switches.map((control) => (control as HTMLButtonElement).labels[0]?.textContent)

  /** The Tools that are switched on, by name. */
  const switchedOn = (tools: HTMLElement) =>
    labels(within(tools).getAllByRole('switch', { checked: true }))

  it('lists every Tool the API serves with its own switch and a plain description', async () => {
    const { tools } = await openForm('native-bare-v2')

    expect(labels(within(tools).getAllByRole('switch'))).toEqual([
      'Play a move',
      'See the board',
      'List legal moves',
      'Test a move',
      'scout_square',
    ])
    expect(switchedOn(tools)).toEqual(['Play a move'])
    expect(within(tools).getByRole('switch', { name: 'Test a move' })).toHaveAccessibleDescription(
      /without playing it/,
    )
  })

  it('describes a Tool it has no words for as the Model is told', async () => {
    const { tools } = await openForm('native-bare-v2')

    expect(within(tools).getByRole('switch', { name: 'scout_square' })).toHaveAccessibleDescription(
      'Describe one square.',
    )
  })

  it('never lets "Play a move" be switched off', async () => {
    const { tools } = await openForm('native-bare-v2')

    const play = within(tools).getByRole('switch', { name: 'Play a move' })
    expect(play).toBeChecked()
    expect(play).toBeDisabled()
    expect(play).toHaveAccessibleDescription(/Always on/)
  })

  it('offers the presets above the list, and choosing one sets the switches', async () => {
    const { user, tools } = await openForm('native-bare-v2')
    const preset = screen.getByLabelText('Start from a preset')
    expect(
      within(preset)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['bare', 'observe', 'scouting'])

    await user.selectOptions(preset, 'observe')

    expect(switchedOn(tools)).toEqual(['Play a move', 'See the board', 'List legal moves'])
  })

  it('names the choice after the preset it equals, and calls any other one custom', async () => {
    const { user, tools } = await openForm('native-bare-v2')
    const preset = screen.getByLabelText('Start from a preset')

    await user.click(within(tools).getByRole('switch', { name: 'List legal moves' }))
    expect(preset).toHaveDisplayValue('custom')

    await user.click(within(tools).getByRole('switch', { name: 'See the board' }))
    expect(preset).toHaveDisplayValue('observe')
  })

  it('saves the Tools that are switched on', async () => {
    let sent: unknown
    server.use(
      http.post('/api/harness-versions', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json(v2, { status: 201 })
      }),
    )
    const { user, tools } = await openForm('native-bare-v2')

    await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
    await user.type(screen.getByLabelText('What changed and why'), 'Only try_move.')
    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    await screen.findByText(/^Saved/)
    expect(sent).toMatchObject({ tools: ['submit_move', 'try_move'] })
  })

  /** The panel that lists what the form changed. */
  const changesPanel = () => screen.getByRole('region', { name: 'What you changed' })

  const warning = /so you won't know which one caused a difference/

  /** The changes it lists, as text. */
  const changesListed = () =>
    within(changesPanel())
      .queryAllByRole('listitem')
      .map((item) => item.textContent)

  it('says that nothing changed while the new version equals its source', async () => {
    await openForm('native-bare-v2')

    expect(changesPanel()).toHaveTextContent('Compared with native-bare-v2')
    expect(changesPanel()).toHaveTextContent('Nothing changed yet.')
    expect(changesListed()).toEqual([])
  })

  it('lists one change without a warning', async () => {
    const { user, tools } = await openForm('native-bare-v2')

    await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))

    expect(changesListed()).toEqual(['Test a move: switched on'])
    expect(within(changesPanel()).queryByText(warning)).not.toBeInTheDocument()
  })

  it('counts each Tool, text and setting as one change and warns from two on', async () => {
    server.use(
      http.get('/api/harness-versions', () =>
        HttpResponse.json([{ ...v1, tool_set: 'custom', tools: ['submit_move', 'get_board'] }]),
      ),
    )
    const { user, tools } = await openForm('native-bare-v1')

    await user.type(screen.getByLabelText('System prompt'), ' Good luck.')
    await user.type(screen.getByLabelText('Turn message template'), ' Go.')
    // Final mix's warning box, read as a note beside the list (research design §33).
    expect(within(changesPanel()).getByRole('note')).toHaveTextContent(
      "You changed 2 things, so you won't know which one caused a difference.",
    )

    await user.type(screen.getByLabelText('Reminder when no tool is called'), ' Now.')
    await user.selectOptions(screen.getByLabelText('Tool-call protocol'), 'text')
    await user.clear(screen.getByLabelText('Temperature'))
    await user.selectOptions(screen.getByLabelText('Reasoning effort'), 'low')
    await user.click(within(tools).getByRole('switch', { name: 'See the board' }))
    await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
    await user.type(screen.getByLabelText('Model calls'), '0')
    await user.clear(screen.getByLabelText('Note characters'))

    expect(changesListed()).toEqual([
      'System prompt: edited',
      'Turn message template: edited',
      'Reminder when no tool is called: edited',
      'Tool-call protocol: native → text',
      'Temperature: 1 → Provider default',
      'Reasoning effort: Not sent → low',
      'See the board: switched off',
      'Test a move: switched on',
      'Model calls: 15 → 150',
      'Note characters: 500 → empty',
    ])
    expect(within(changesPanel()).getByText(warning)).toHaveTextContent('You changed 10 things')
  })

  it('does not count the name or the change note', async () => {
    const { user } = await openForm('native-bare-v2')

    await user.type(screen.getByLabelText('Name'), '-calm')
    await user.type(screen.getByLabelText('What changed and why'), 'Nothing really.')

    expect(changesListed()).toEqual([])
    expect(changesPanel()).toHaveTextContent('Nothing changed yet.')
  })

  /** The switch that asks for an Explanation with every Move (#222). */
  const explanationSwitch = () => screen.getByRole('switch', { name: /Ask for an Explanation/ })

  it('asks for an Explanation on the text protocol and saves sentence 1', async () => {
    let sent: unknown
    server.use(
      http.post('/api/harness-versions', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json(v2, { status: 201 })
      }),
    )
    const { user } = await openForm('native-bare-v2')
    expect(explanationSwitch()).not.toBeChecked()

    await user.click(explanationSwitch())

    expect(explanationSwitch()).toBeChecked()
    expect(screen.getByLabelText('Tool-call protocol')).toHaveDisplayValue('text')
    await user.type(screen.getByLabelText('What changed and why'), 'Ask for an Explanation.')
    await user.click(screen.getByRole('button', { name: 'Save new version' }))
    await screen.findByText(/^Saved/)
    expect(sent).toMatchObject({ tool_call_protocol: 'text', explanation_sentence_version: 1 })
  })

  it('says in plain words that asking for an Explanation can change how a Model plays', async () => {
    await openForm('native-bare-v2')

    expect(explanationSwitch()).toHaveAccessibleDescription(
      /Asking can change how a Model plays, so compare it with a version that does not ask\./,
    )
  })

  it('lists asking for an Explanation and the protocol it leads to as two changes', async () => {
    const { user } = await openForm('native-bare-v2')

    await user.click(explanationSwitch())

    expect(changesListed()).toEqual([
      'Tool-call protocol: native → text',
      'Explanation: not asked → asked with sentence 1',
    ])
  })

  it('removes a change that is undone', async () => {
    const { user, tools } = await openForm('native-bare-v2')
    const board = within(tools).getByRole('switch', { name: 'See the board' })
    await user.click(board)
    await user.type(screen.getByLabelText('System prompt'), '!')
    await user.type(screen.getByLabelText('Model calls'), '0')
    expect(changesListed()).toHaveLength(3)

    await user.click(board)
    await user.type(screen.getByLabelText('System prompt'), '{Backspace}')
    await user.type(screen.getByLabelText('Model calls'), '{Backspace}')

    expect(changesListed()).toEqual([])
    expect(changesPanel()).toHaveTextContent('Nothing changed yet.')
  })

  it('announces the list and its warning politely, in a region that stays on the page', async () => {
    const { user, tools } = await openForm('native-bare-v2')
    const announced = within(changesPanel()).getByRole('status')

    await user.click(within(tools).getByRole('switch', { name: 'See the board' }))
    await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))

    expect(announced).toHaveTextContent('See the board: switched on')
    expect(announced).toHaveTextContent('You changed 2 things')
  })

  it('saves a version with several changes despite the warning', async () => {
    const requests = recordRequests()
    server.use(http.post('/api/harness-versions', () => HttpResponse.json(v2, { status: 201 })))
    const { user, tools } = await openForm('native-bare-v2')
    await user.click(within(tools).getByRole('switch', { name: 'See the board' }))
    await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
    expect(within(changesPanel()).getByText(warning)).toBeInTheDocument()

    await user.type(screen.getByLabelText('What changed and why'), 'A new direction.')
    await user.click(screen.getByRole('button', { name: 'Save new version' }))

    expect(await screen.findByText(/^Saved/)).toBeInTheDocument()
    expect(requests).toContain('POST /api/harness-versions')
  })

  it('says so while the Tools load', async () => {
    server.use(
      http.get('/api/tools', async () => {
        await delay('infinite')
        return HttpResponse.json(null)
      }),
    )
    const user = userEvent.setup()
    openHarnesses()
    await user.click(
      await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
    )

    expect(screen.getByText('Loading the Tools…')).toHaveRole('status')
  })

  it.each(['/api/tools', '/api/tool-sets'])(
    'shows why the Tools cannot be changed when %s fails, and which ones it keeps',
    async (path) => {
      server.use(http.get(path, () => problem(500, 'internal_error', 'Unexpected error')))
      const user = userEvent.setup()
      openHarnesses()
      await user.click(
        await screen.findByRole('button', { name: 'New version from this (native-bare-v2)' }),
      )

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent(
        'The Tools could not be loaded: Something went wrong on the server.',
      )
      expect(alert).toHaveTextContent('This version keeps its Tools: Play a move.')
    },
  )

  it('keeps a Tool that is no longer served and asks to switch it off', async () => {
    server.use(
      http.get('/api/harness-versions', () =>
        HttpResponse.json([{ ...v1, tool_set: 'custom', tools: ['submit_move', 'retired'] }]),
      ),
    )
    const { user, tools } = await openForm('native-bare-v1')
    const retired = within(tools).getByRole('switch', { name: 'retired' })
    expect(retired).toBeChecked()
    expect(retired).toHaveAccessibleDescription(
      'No longer available. Switch it off to save this version.',
    )

    await user.click(retired)

    expect(switchedOn(tools)).toEqual(['Play a move'])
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
    expect(second).toHaveTextContent('Custom Tools: Play a move, Test a move')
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
      tools: v2.tools,
      tool_call_protocol: v2.tool_call_protocol,
      reasoning_effort: v2.reasoning_effort,
      turn_budget: v2.turn_budget,
      explanation_sentence_version: null,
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

  it('previews the prompt with the Explanation sentence when it is asked for', async () => {
    const sentence = 'With each move, write one or two sentences explaining why you chose it.'
    let sent: unknown
    server.use(
      http.post('/api/harness-versions/preview', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json({
          fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
          system_prompt: `${v2.system_prompt}\n${sentence}\n\nYou call tools by writing a tool call block`,
          turn_message: 'Position (FEN): rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b',
          function_names: [],
        })
      }),
    )
    const { user } = await openForm('native-bare-v2')

    await user.click(explanationSwitch())
    await user.click(screen.getByRole('button', { name: 'Preview' }))

    const shown = await screen.findByRole('region', { name: 'Preview' })
    expect(within(shown).getByLabelText('System prompt sent')).toHaveTextContent(sentence)
    expect(sent).toMatchObject({ tool_call_protocol: 'text', explanation_sentence_version: 1 })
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
