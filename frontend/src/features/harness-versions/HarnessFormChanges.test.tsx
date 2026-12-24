import { fireEvent, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  changesListed,
  changesPane,
  note,
  openForm,
  openTechnical,
  save,
  stubResizeObserver,
} from './testHelpers.tsx'
import { v1, v2 } from '@/test/fixtures/harnessVersions.ts'
import { recordRequests, server } from '@/test/server.ts'

beforeEach(stubResizeObserver)

// The form's "What you changed" pane (research design §33.10).
// The default handlers serve `v1` and `v2` and the Tools of `@/test/fixtures/toolSets.ts`.
const warning = /so you won't know which one caused a difference/

describe('AI setup form', () => {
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
})
