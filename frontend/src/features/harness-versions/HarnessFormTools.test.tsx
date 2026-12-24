import { screen, within } from '@testing-library/react'
import { delay } from 'msw'
import { http, HttpResponse } from 'msw/http'
import { beforeEach, describe, expect, it } from 'vitest'
import { openAt } from '@/test/openAt.tsx'
import {
  captureSave,
  labels,
  note,
  openForm,
  save,
  stubResizeObserver,
  switchedOn,
} from './testHelpers.tsx'
import { v1, v2 } from '@/test/fixtures/harnessVersions.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { server } from '@/test/server.ts'

beforeEach(stubResizeObserver)

// The form's Tools pane (research design §33.10, §33.19).
// The default handlers serve `v1` and `v2` and the Tools of `@/test/fixtures/toolSets.ts`.
const toolsPane = () => screen.getByRole('region', { name: 'Tools' })

describe('AI setup form', () => {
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
      const sent = captureSave(v2)
      const { user, tools } = await openForm()

      await user.click(within(tools).getByRole('switch', { name: 'Test a move' }))
      await user.type(note(), 'Only try_move.')
      await user.click(save())

      await screen.findByText(/^Saved/)
      expect(sent()).toMatchObject({ tools: ['submit_move', 'try_move'] })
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
})
