import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw/http'
import { beforeEach, describe, expect, it } from 'vitest'
import { openAt } from '@/test/openAt.tsx'
import {
  captureSave,
  explanationSwitch,
  note,
  openForm,
  openTechnical,
  save,
  stubResizeObserver,
  switchedOn,
} from './testHelpers.tsx'
import { startingValues, v1, v2 } from '@/test/fixtures/harnessVersions.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { recordRequests, server } from '@/test/server.ts'

beforeEach(stubResizeObserver)

// Final mix's form in three panes at `/harnesses/new` (research design §33.10, §33.20): the page,
// a setup built from zero and Cancel. The default handlers serve `v1` and `v2` and the Tools of
// `@/test/fixtures/toolSets.ts`.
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
      const sent = captureSave({
        ...v1,
        id: '00000000-0000-4000-8000-000000000103',
        name: 'text-bare-v1',
      })
      const { user } = await openFromZero()

      await user.clear(screen.getByLabelText('Name'))
      await user.type(screen.getByLabelText('Name'), 'text-bare-v1')
      await user.type(whyThisSetup(), 'A plain baseline.')
      await user.click(save())

      expect(await screen.findByText('Saved text-bare-v1.')).toBeInTheDocument()
      expect(window.location.pathname).toBe('/harnesses')
      expect(sent()).toEqual({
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
})
