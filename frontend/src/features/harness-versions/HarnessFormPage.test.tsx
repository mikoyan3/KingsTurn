import { QueryClient } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay } from 'msw'
import { http, HttpResponse } from 'msw/http'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import { startingValues, v1, v2 } from '@/test/fixtures/harnessVersions.ts'
import { problem } from '@/test/fixtures/problems.ts'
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

// Final mix's form in three panes at `/harnesses/new?from=<id>` (research design §33.10, §33.19).
// The default handlers serve `v1` and `v2` and the Tools of `@/test/fixtures/toolSets.ts`.
function openAt(address: string) {
  window.history.pushState({}, '', address)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

/** Opens the form made from `version` and waits for its Tools. */
async function openForm(version = v2) {
  const user = userEvent.setup()
  openAt(`/harnesses/new?from=${version.id}`)
  const tools = await screen.findByRole('list', { name: 'Tools' })
  return { user, tools }
}

/** Opens "Technical details". */
async function openTechnical(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Technical details' }))
}

/** The label of each of these switches. */
const labels = (switches: HTMLElement[]) =>
  switches.map((control) =>
    control instanceof HTMLButtonElement ? control.labels[0]?.textContent : undefined,
  )

/** The Tools that are switched on, by name. */
const switchedOn = (tools: HTMLElement) =>
  labels(within(tools).queryAllByRole('switch', { checked: true }))

const toolsPane = () => screen.getByRole('region', { name: 'Tools' })
const changesPane = () => screen.getByRole('region', { name: 'What you changed' })
const save = () => screen.getByRole('button', { name: 'Save AI setup' })
const note = () => screen.getByLabelText('Why this change?')
const explanationSwitch = () => screen.getByRole('switch', { name: 'Ask for an explanation' })

/** The changes the side pane lists, as text. */
const changesListed = () =>
  within(changesPane())
    .queryAllByRole('listitem')
    .map((item) => item.textContent)

const warning = /so you won't know which one caused a difference/

describe('AI setup form', () => {
  it('names the page and says what a setup is', async () => {
    await openForm()

    expect(screen.getByRole('heading', { level: 1, name: 'New AI setup' })).toBeInTheDocument()
    expect(
      screen.getByText(/is everything a model is given: its prompt, its tools and its limits\./),
    ).toBeInTheDocument()
  })

  it('pre-fills the form from a version and suggests the next name', async () => {
    const { user } = await openForm()

    const form = screen.getByRole('form', { name: 'New version from native-bare-v2' })
    expect(within(form).getByLabelText('Name')).toHaveValue('native-bare-v3')
    const prompt = within(form).getByLabelText('Prompt')
    expect(prompt).toHaveValue(v2.system_prompt)
    expect(prompt).not.toHaveClass('font-mono')
    expect(within(form).getByRole('slider', { name: 'Randomness' })).toHaveValue('1')
    expect(explanationSwitch()).not.toBeChecked()
    expect(within(form).queryByLabelText('Turn message template')).not.toBeInTheDocument()

    await openTechnical(user)

    expect(within(form).getByLabelText('Turn message template')).toHaveValue(
      v2.turn_message_template,
    )
    expect(within(form).getByLabelText('Turn message template')).toHaveClass('font-mono')
    expect(within(form).getByLabelText('Reminder when no tool is called')).toHaveValue(
      v2.no_tool_call_reminder,
    )
    expect(within(form).getByLabelText('Tool-call protocol')).toHaveValue('native')
    expect(within(form).getByLabelText('Reasoning effort')).toHaveValue('')
    expect(within(form).getByLabelText('Illegal move attempts')).toHaveValue(5)
    expect(note()).toHaveValue('')
  })

  it('says when the address names no AI setup, with a way back', async () => {
    openAt('/harnesses/new?from=00000000-0000-4000-8000-000000000999')

    expect(await screen.findByText(/No AI setup has this address\./)).toHaveRole('status')
    expect(screen.getByRole('link', { name: 'Back to AI setups' })).toHaveAttribute(
      'href',
      '/harnesses',
    )
  })

  describe('from zero (§33.20)', () => {
    /** Opens the form for a setup built from zero and waits for its Tools. */
    async function openFromZero() {
      const user = userEvent.setup()
      openAt('/harnesses/new')
      const tools = await screen.findByRole('list', { name: 'Tools' })
      return { user, tools }
    }

    const thisSetup = () => screen.getByRole('region', { name: 'This setup' })
    const whyThisSetup = () => screen.getByLabelText('Why this setup?')

    /** The summary of "This setup", as `term: definition` pairs. */
    const summary = () => {
      const pane = thisSetup()
      const terms = within(pane).getAllByRole('term')
      const definitions = within(pane).getAllByRole('definition')
      return terms.map((term, i) => `${term.textContent}: ${definitions[i]?.textContent ?? ''}`)
    }

    it('opens from "New AI setup" on the list, filled with the starting values the API serves', async () => {
      const user = userEvent.setup()
      openAt('/harnesses')
      await user.click(await screen.findByRole('link', { name: 'New AI setup' }))
      const tools = await screen.findByRole('list', { name: 'Tools' })

      expect(window.location.pathname).toBe('/harnesses/new')
      const form = screen.getByRole('form', { name: 'New AI setup' })
      expect(within(form).getByLabelText('Name')).toHaveValue(startingValues.name)
      expect(within(form).getByLabelText('Prompt')).toHaveValue(startingValues.system_prompt)
      expect(within(form).getByRole('slider', { name: 'Randomness' })).toHaveAttribute(
        'aria-valuetext',
        "Provider's default",
      )
      expect(explanationSwitch()).not.toBeChecked()
      expect(switchedOn(tools)).toEqual([])

      await openTechnical(user)

      expect(within(form).getByLabelText('Turn message template')).toHaveValue(
        startingValues.turn_message_template,
      )
      expect(within(form).getByLabelText('Tool-call protocol')).toHaveValue('text')
      expect(within(form).getByLabelText('Model calls')).toHaveValue(15)
    })

    it('shows "This setup" with a summary instead of a list of changes', async () => {
      await openFromZero()

      expect(screen.queryByRole('region', { name: 'What you changed' })).not.toBeInTheDocument()
      expect(summary()).toEqual([
        'Tools: 1 of 6',
        'Tool-call protocol: text',
        "Randomness: Provider's default",
        'Explanation: Not asked for',
      ])
    })

    it('keeps the summary current, with no change count, mark or warning', async () => {
      const { user, tools } = await openFromZero()

      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
      await user.click(within(tools).getByRole('switch', { name: 'Leave a note' }))
      await user.click(explanationSwitch())
      fireEvent.change(screen.getByRole('slider', { name: 'Randomness' }), {
        target: { value: '0.4' },
      })

      expect(summary()).toEqual([
        'Tools: 3 of 6',
        'Tool-call protocol: text',
        'Randomness: 0.4',
        'Explanation: Asked for',
      ])
      expect(within(thisSetup()).queryByRole('listitem')).not.toBeInTheDocument()
      expect(thisSetup()).not.toHaveTextContent(warning)
      expect(
        within(tools).getByRole('switch', { name: 'Test a move' }),
      ).not.toHaveAccessibleDescription(/Changed/)
    })

    it('requires "Why this setup?" and keeps Save off until it is written', async () => {
      const { user } = await openFromZero()

      expect(whyThisSetup()).toBeRequired()
      expect(save()).toBeDisabled()
      expect(save()).toHaveAccessibleDescription('Write why first.')

      await user.type(whyThisSetup(), 'A plain baseline.')

      expect(save()).toBeEnabled()
    })

    it('saves the setup with its note and no source, and returns to the list', async () => {
      let sent: unknown
      server.use(
        http.post('/api/harness-versions', async ({ request }) => {
          sent = await request.json()
          return HttpResponse.json(
            { ...v1, id: '00000000-0000-4000-8000-000000000103', name: 'text-bare-v1' },
            { status: 201 },
          )
        }),
      )
      const { user } = await openFromZero()

      await user.clear(screen.getByLabelText('Name'))
      await user.type(screen.getByLabelText('Name'), 'text-bare-v1')
      await user.type(whyThisSetup(), 'A plain baseline.')
      await user.click(save())

      expect(await screen.findByText('Saved text-bare-v1.')).toBeInTheDocument()
      expect(window.location.pathname).toBe('/harnesses')
      expect(sent).toEqual({
        ...startingValues,
        name: 'text-bare-v1',
        change_note: 'A plain baseline.',
      })
    })

    it('says when the starting values cannot be loaded', async () => {
      server.use(
        http.get('/api/harness-versions/starting-values', () =>
          problem(503, 'no_database', 'The database is not reachable.'),
        ),
      )
      openAt('/harnesses/new')

      expect(await screen.findByText(/The starting values/)).toBeInTheDocument()
    })
  })

  it('goes back to the list on Cancel, saving nothing', async () => {
    const requests = recordRequests()
    const { user } = await openForm()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(await screen.findByRole('list', { name: 'AI setups' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/harnesses')
    expect(requests.filter((request) => request.startsWith('POST '))).toEqual([])
  })

  describe('Tools pane', () => {
    it('lists each optional Tool with a switch and a plain description, and how many are on', async () => {
      const { tools } = await openForm()

      expect(labels(within(tools).getAllByRole('switch'))).toEqual([
        'See the board',
        'List legal moves',
        'Test a move',
        'Leave a note',
        'scout_square',
      ])
      expect(switchedOn(tools)).toEqual([])
      expect(
        within(tools).getByRole('switch', { name: 'Test a move' }),
      ).toHaveAccessibleDescription(/without playing it/)
      expect(toolsPane()).toHaveTextContent('1 of 6 on')
    })

    it('says "Play a move" is always on, with no switch to turn it off', async () => {
      const { tools } = await openForm()

      const play = within(tools).getByText('Play a move').closest('li')
      expect(play).toHaveTextContent('Always on')
      expect(within(tools).queryByRole('switch', { name: 'Play a move' })).not.toBeInTheDocument()
    })

    it('describes a Tool it has no words for as the Model is told', async () => {
      const { tools } = await openForm()

      expect(
        within(tools).getByRole('switch', { name: 'scout_square' }),
      ).toHaveAccessibleDescription('Describe one square.')
    })

    it('offers three base sets as buttons, the current one pressed', async () => {
      await openForm()

      const bases = within(toolsPane()).getByRole('group', { name: 'Base set' })
      expect(
        within(bases)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual(['Move only', 'See the board', 'See and test moves'])
      expect(within(bases).getByRole('button', { name: 'Move only' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(within(bases).getByRole('button', { name: 'See the board' })).toHaveAttribute(
        'aria-pressed',
        'false',
      )
    })

    it('sets the core Tools from a base set and leaves the optional layers as they are', async () => {
      const { user, tools } = await openForm()
      const bases = within(toolsPane()).getByRole('group', { name: 'Base set' })
      await user.click(within(tools).getByRole('switch', { name: 'Leave a note' }))

      await user.click(within(bases).getByRole('button', { name: 'See and test moves' }))

      expect(switchedOn(tools)).toEqual([
        'See the board',
        'List legal moves',
        'Test a move',
        'Leave a note',
      ])
      expect(toolsPane()).toHaveTextContent('5 of 6 on')
    })

    it('names the preset the choice equals, or says it is a custom choice', async () => {
      const { user, tools } = await openForm()
      expect(toolsPane()).toHaveTextContent('Equals preset bare')

      await user.click(within(tools).getByRole('switch', { name: 'Leave a note' }))
      expect(toolsPane()).toHaveTextContent('Equals preset bare+memory')

      await user.click(within(tools).getByRole('switch', { name: 'List legal moves' }))
      expect(toolsPane()).toHaveTextContent('Custom choice')
      const bases = within(toolsPane()).getByRole('group', { name: 'Base set' })
      expect(within(bases).queryByRole('button', { pressed: true })).not.toBeInTheDocument()
    })

    it('marks a Tool switched away from the setup it starts from', async () => {
      const { user, tools } = await openForm()

      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))

      expect(
        within(tools).getByRole('switch', { name: 'Test a move' }),
      ).toHaveAccessibleDescription(/Changed from native-bare-v2\./)
      expect(
        within(tools).getByRole('switch', { name: 'See the board' }),
      ).not.toHaveAccessibleDescription(/Changed/)
    })

    it('saves the Tools that are switched on', async () => {
      let sent: unknown
      server.use(
        http.post('/api/harness-versions', async ({ request }) => {
          sent = await request.json()
          return HttpResponse.json(v2, { status: 201 })
        }),
      )
      const { user, tools } = await openForm()

      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
      await user.type(note(), 'Only try_move.')
      await user.click(save())

      await screen.findByText(/^Saved/)
      expect(sent).toMatchObject({ tools: ['submit_move', 'try_move'] })
    })

    it('says so while the Tools load', async () => {
      server.use(
        http.get('/api/tools', async () => {
          await delay('infinite')
          return HttpResponse.json(null)
        }),
      )
      openAt(`/harnesses/new?from=${v2.id}`)

      expect(await screen.findByText('Loading the Tools…')).toHaveRole('status')
    })

    it.each(['/api/tools', '/api/tool-sets'])(
      'shows why the Tools cannot be changed when %s fails, and which ones it keeps',
      async (path) => {
        server.use(http.get(path, () => problem(500, 'internal_error', 'Unexpected error')))
        openAt(`/harnesses/new?from=${v2.id}`)

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent(
          'The tools could not be loaded: Something went wrong on the server.',
        )
        expect(alert).toHaveTextContent('This setup keeps its tools: Play a move.')
      },
    )

    it('keeps a Tool that is no longer served and asks to switch it off', async () => {
      server.use(
        http.get('/api/harness-versions', () =>
          HttpResponse.json([{ ...v1, tool_set: 'custom', tools: ['submit_move', 'retired'] }]),
        ),
      )
      const { user, tools } = await openForm(v1)
      const retired = within(tools).getByRole('switch', { name: 'retired' })
      expect(retired).toBeChecked()
      expect(retired).toHaveAccessibleDescription(
        'No longer available. Switch it off to save this setup.',
      )

      await user.click(retired)

      expect(switchedOn(tools)).toEqual([])
    })
  })

  describe('What you changed pane', () => {
    it('says that nothing changed while the new version equals its source', async () => {
      await openForm()

      expect(changesPane()).toHaveTextContent("Compared with 'native-bare-v2'")
      expect(changesPane()).toHaveTextContent('Nothing changed yet.')
      expect(changesListed()).toEqual([])
    })

    it('lists one change in Final mix words, without a warning', async () => {
      const { user, tools } = await openForm()

      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))

      expect(changesListed()).toEqual(["Added 'Test a move'"])
      expect(within(changesPane()).queryByText(warning)).not.toBeInTheDocument()
    })

    it('counts each Tool, text and setting as one change and warns from two on', async () => {
      server.use(
        http.get('/api/harness-versions', () =>
          HttpResponse.json([{ ...v1, tool_set: 'custom', tools: ['submit_move', 'get_board'] }]),
        ),
      )
      const { user, tools } = await openForm(v1)

      await user.type(screen.getByLabelText('Prompt'), ' Good luck.')
      fireEvent.change(screen.getByRole('slider', { name: 'Randomness' }), {
        target: { value: '1.2' },
      })
      // Final mix's warning box, read as a note beside the list (research design §33).
      expect(within(changesPane()).getByRole('note')).toHaveTextContent(
        "You changed 2 things, so you won't know which one caused a difference.",
      )

      await openTechnical(user)
      await user.type(screen.getByLabelText('Turn message template'), ' Go.')
      await user.type(screen.getByLabelText('Reminder when no tool is called'), ' Now.')
      await user.selectOptions(screen.getByLabelText('Tool-call protocol'), 'text')
      await user.selectOptions(screen.getByLabelText('Reasoning effort'), 'low')
      await user.click(within(tools).getByRole('switch', { name: 'See the board' }))
      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
      await user.type(screen.getByLabelText('Model calls'), '0')
      await user.clear(screen.getByLabelText('Note characters'))

      expect(changesListed()).toEqual([
        'Edited the prompt',
        'Edited the turn message template',
        'Edited the reminder',
        'Tool-call protocol is now text',
        'Randomness is now 1.2',
        'Reasoning effort is now low',
        "Removed 'See the board'",
        "Added 'Test a move'",
        'Model calls is now 150',
        'Note characters is now empty',
      ])
      expect(within(changesPane()).getByText(warning)).toHaveTextContent('You changed 10 things')
    })

    it('says when a reasoning effort is no longer sent', async () => {
      server.use(
        http.get('/api/harness-versions', () =>
          HttpResponse.json([v1, { ...v2, reasoning_effort: 'low' }]),
        ),
      )
      const { user } = await openForm()
      await openTechnical(user)

      await user.selectOptions(screen.getByLabelText('Reasoning effort'), '')

      expect(changesListed()).toEqual(['Reasoning effort is no longer sent'])
    })

    it('does not count the name or the note', async () => {
      const { user } = await openForm()

      await user.type(screen.getByLabelText('Name'), '-calm')
      await user.type(note(), 'Nothing really.')

      expect(changesListed()).toEqual([])
      expect(changesPane()).toHaveTextContent('Nothing changed yet.')
    })

    it('removes a change that is undone', async () => {
      const { user, tools } = await openForm()
      const board = within(tools).getByRole('switch', { name: 'See the board' })
      await user.click(board)
      await user.type(screen.getByLabelText('Prompt'), '!')
      expect(changesListed()).toHaveLength(2)

      await user.click(board)
      await user.type(screen.getByLabelText('Prompt'), '{Backspace}')

      expect(changesListed()).toEqual([])
      expect(changesPane()).toHaveTextContent('Nothing changed yet.')
    })

    it('announces the list and its warning politely, in a region that stays on the page', async () => {
      const { user, tools } = await openForm()
      const announced = within(changesPane()).getByRole('status')

      await user.click(within(tools).getByRole('switch', { name: 'See the board' }))
      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))

      expect(announced).toHaveTextContent("Added 'See the board'")
      expect(announced).toHaveTextContent('You changed 2 things')
    })

    it('keeps "Save AI setup" off until something changed and the note is written, and says why', async () => {
      const { user, tools } = await openForm()
      expect(within(changesPane()).getByRole('button', { name: 'Save AI setup' })).toBeDisabled()
      expect(save()).toHaveAccessibleDescription('Change something and write why first.')

      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
      expect(save()).toBeDisabled()
      expect(save()).toHaveAccessibleDescription('Write why first.')

      await user.type(note(), '   ')
      expect(save()).toBeDisabled()

      await user.type(note(), 'Test before playing.')
      expect(save()).toBeEnabled()
      expect(save()).not.toHaveAccessibleDescription()
    })

    it('says what is missing when only a change is', async () => {
      const { user } = await openForm()

      await user.type(note(), 'Why not.')

      expect(save()).toBeDisabled()
      expect(save()).toHaveAccessibleDescription('Change something first.')
    })

    it('asks for the note under its own words, naming the exact term', async () => {
      await openForm()

      expect(within(changesPane()).getByLabelText('Why this change?')).toBeRequired()
      expect(within(changesPane()).getByRole('button', { name: 'reason' })).toBeInTheDocument()
    })

    it('saves a version with several changes despite the warning', async () => {
      const requests = recordRequests()
      server.use(http.post('/api/harness-versions', () => HttpResponse.json(v2, { status: 201 })))
      const { user, tools } = await openForm()
      await user.click(within(tools).getByRole('switch', { name: 'See the board' }))
      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
      expect(within(changesPane()).getByText(warning)).toBeInTheDocument()

      await user.type(note(), 'A new direction.')
      await user.click(save())

      expect(await screen.findByText(/^Saved/)).toBeInTheDocument()
      expect(requests).toContain('POST /api/harness-versions')
    })
  })

  describe('Explanation', () => {
    it('asks for an explanation on the text protocol and saves sentence 1', async () => {
      let sent: unknown
      server.use(
        http.post('/api/harness-versions', async ({ request }) => {
          sent = await request.json()
          return HttpResponse.json(v2, { status: 201 })
        }),
      )
      const { user } = await openForm()

      await user.click(explanationSwitch())

      expect(explanationSwitch()).toBeChecked()
      expect(changesListed()).toEqual([
        'Tool-call protocol is now text',
        'Now asks for an explanation',
      ])
      await user.type(note(), 'Ask for an explanation.')
      await user.click(save())
      await screen.findByText(/^Saved/)
      expect(sent).toMatchObject({ tool_call_protocol: 'text', explanation_sentence_version: 1 })
    })

    it('says what it asks for and that asking can change how a model plays', async () => {
      await openForm()

      expect(explanationSwitch()).toHaveAccessibleDescription(
        /^One or two sentences with every move\..*Asking can change how a model plays/,
      )
    })

    it('says when an explanation is no longer asked for', async () => {
      server.use(
        http.get('/api/harness-versions', () =>
          HttpResponse.json([
            v1,
            { ...v2, explanation_sentence_version: 1, tool_call_protocol: 'text' },
          ]),
        ),
      )
      const { user } = await openForm()

      await user.click(explanationSwitch())

      expect(changesListed()).toEqual(['No longer asks for an explanation'])
    })
  })

  describe('Randomness', () => {
    it('is a slider from predictable to surprising over the temperature range', async () => {
      await openForm()

      const slider = screen.getByRole('slider', { name: 'Randomness' })
      expect(slider).toHaveAttribute('min', '0')
      expect(slider).toHaveAttribute('max', '2')
      expect(slider.closest('div')?.parentElement).toHaveTextContent(/Predictable.*Surprising/)
    })

    it("can leave the randomness to the provider's default", async () => {
      let sent: unknown
      server.use(
        http.post('/api/harness-versions', async ({ request }) => {
          sent = await request.json()
          return HttpResponse.json(v2, { status: 201 })
        }),
      )
      const { user } = await openForm()
      await openTechnical(user)

      await user.click(screen.getByRole('switch', { name: "Provider's default randomness" }))

      expect(screen.getByRole('slider', { name: 'Randomness' })).toHaveAttribute(
        'aria-valuetext',
        "Provider's default",
      )
      expect(changesListed()).toEqual(["Randomness is now the provider's default"])
      await user.type(note(), 'Let the provider choose.')
      await user.click(save())
      await screen.findByText(/^Saved/)
      expect(sent).toMatchObject({ temperature: null })
    })
  })

  describe('Saving', () => {
    it('saves the changed copy as a new version with its note, and returns to the list', async () => {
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
      const { user } = await openForm()

      fireEvent.change(screen.getByRole('slider', { name: 'Randomness' }), {
        target: { value: '0.2' },
      })
      await user.type(note(), 'Steadier play?')
      await user.click(save())

      expect(await screen.findByText('Saved native-bare-v3.')).toBeInTheDocument()
      expect(window.location.pathname).toBe('/harnesses')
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

    it('refuses an empty Turn budget limit instead of saving it as 0', async () => {
      const requests = recordRequests()
      const { user } = await openForm()
      await openTechnical(user)

      await user.clear(screen.getByLabelText('Model calls'))
      await user.type(note(), 'Fewer model calls.')
      await user.click(save())

      const modelCalls = screen.getByLabelText('Model calls')
      expect(modelCalls).toBeInvalid()
      expect(modelCalls).toHaveAccessibleDescription('Enter a whole number of at least 1.')
      expect(screen.getByLabelText('Note characters')).toBeValid()
      expect(requests.filter((request) => request.startsWith('POST '))).toEqual([])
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
      const { user, tools } = await openForm()

      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
      await user.type(note(), 'Again.')
      await user.click(save())

      expect(await within(changesPane()).findByRole('alert')).toHaveTextContent(
        'Another AI setup already has this name. Choose another name.',
      )
    })

    it('opens "Technical details" to show a field there that the API refused', async () => {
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
      const { user, tools } = await openForm()

      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
      await user.type(note(), 'No calls.')
      await user.click(save())

      const modelCalls = await screen.findByLabelText('Model calls')
      expect(modelCalls).toBeInvalid()
      expect(modelCalls).toHaveAccessibleDescription('Input should be greater than or equal to 1')
      expect(within(changesPane()).getByRole('alert')).toHaveTextContent(
        'Check these fields: turn_budget.max_model_calls: Input should be greater than or equal to 1',
      )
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
      const { user } = await openForm()

      await user.type(screen.getByLabelText('Prompt'), ' More.')
      await user.type(note(), 'Longer prompt.')
      await user.click(save())

      await screen.findByRole('alert')
      const prompt = screen.getByLabelText('Prompt')
      expect(prompt).toHaveAccessibleDescription('String should have at most 16000 characters')
      expect(prompt).toBeInvalid()
      expect(screen.getByLabelText('Name')).toBeValid()
    })

    it('asks for a name without tabs or line breaks before sending', async () => {
      const requests = recordRequests()
      const { user, tools } = await openForm()
      const name = screen.getByLabelText('Name')
      await user.clear(name)
      await user.click(name)
      await user.paste('steady\tv1')
      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
      await user.type(note(), 'Renamed.')

      await user.click(save())

      expect(name).toBeInvalid()
      expect(name).toHaveAccessibleDescription('Write the name on one line, without tabs.')
      expect(requests).not.toContain('POST /api/harness-versions')
    })

    it('limits each text field to the length the API accepts', async () => {
      const { user } = await openForm()
      await openTechnical(user)

      const maxLength = (label: string) => screen.getByLabelText(label).getAttribute('maxlength')
      expect(maxLength('Name')).toBe('200')
      expect(maxLength('Prompt')).toBe('16000')
      expect(maxLength('Turn message template')).toBe('4000')
      expect(maxLength('Reminder when no tool is called')).toBe('1000')
      expect(maxLength('Why this change?')).toBe('2000')
    })
  })

  describe('Preview', () => {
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
      const { user } = await openForm()
      await openTechnical(user)

      await user.selectOptions(screen.getByLabelText('Tool-call protocol'), 'text')
      await user.click(
        within(changesPane()).getByRole('button', { name: 'Preview what the model reads' }),
      )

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

    it('previews the prompt with the explanation sentence when it is asked for', async () => {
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
      const { user } = await openForm()

      await user.click(explanationSwitch())
      await user.click(screen.getByRole('button', { name: 'Preview what the model reads' }))

      const shown = await screen.findByRole('region', { name: 'Preview' })
      expect(within(shown).getByLabelText('System prompt sent')).toHaveTextContent(sentence)
      expect(sent).toMatchObject({ tool_call_protocol: 'text', explanation_sentence_version: 1 })
    })

    it('hides a preview once the draft changes', async () => {
      server.use(
        http.post('/api/harness-versions/preview', () =>
          HttpResponse.json({
            fen: 'x',
            system_prompt: 'S',
            turn_message: 'T',
            function_names: [],
          }),
        ),
      )
      const { user, tools } = await openForm()
      await user.click(screen.getByRole('button', { name: 'Preview what the model reads' }))
      await screen.findByRole('region', { name: 'Preview' })

      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))

      expect(screen.queryByRole('region', { name: 'Preview' })).not.toBeInTheDocument()
    })
  })
})
