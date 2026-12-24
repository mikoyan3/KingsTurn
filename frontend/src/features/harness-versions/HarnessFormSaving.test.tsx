import { fireEvent, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  captureSave,
  changesListed,
  changesPane,
  explanationSwitch,
  note,
  openForm,
  openTechnical,
  save,
  stubResizeObserver,
} from './testHelpers.tsx'
import { v1, v2 } from '@/test/fixtures/harnessVersions.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { recordRequests, server } from '@/test/server.ts'

beforeEach(stubResizeObserver)

// The form's Explanation and Randomness, saving a new version and previewing it.
// The default handlers serve `v1` and `v2` and the Tools of `@/test/fixtures/toolSets.ts`.
describe('AI setup form', () => {
  describe('Explanation', () => {
    it('asks for an explanation on the text protocol and saves sentence 1', async () => {
      const sent = captureSave(v2)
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
      expect(sent()).toMatchObject({ tool_call_protocol: 'text', explanation_sentence_version: 1 })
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
      const sent = captureSave(v2)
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
      expect(sent()).toMatchObject({ temperature: null })
    })
  })

  describe('Saving', () => {
    it('saves the changed copy as a new version with its note, and returns to the list', async () => {
      const sent = captureSave({
        ...v2,
        id: '00000000-0000-4000-8000-000000000103',
        name: 'native-bare-v3',
      })
      const { user } = await openForm()

      fireEvent.change(screen.getByRole('slider', { name: 'Randomness' }), {
        target: { value: '0.2' },
      })
      await user.type(note(), 'Steadier play?')
      await user.click(save())

      expect(await screen.findByText('Saved native-bare-v3.')).toBeInTheDocument()
      expect(window.location.pathname).toBe('/harnesses')
      expect(sent()).toEqual({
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

    it('refuses a Turn budget limit that is not written in plain digits', async () => {
      const requests = recordRequests()
      const { user } = await openForm()
      await openTechnical(user)
      const modelCalls = screen.getByLabelText('Model calls')

      // The browser lets `1e1` into a number field.
      fireEvent.change(modelCalls, { target: { value: '1e1' } })
      await user.type(note(), 'Fewer model calls.')
      await user.click(save())

      expect(modelCalls).toHaveAccessibleDescription('Enter a whole number of at least 1.')
      expect(changesListed()).toEqual(['Model calls is now 1e1'])
      expect(
        requests.filter((request) => request.startsWith('POST /api/harness-versions')),
      ).toEqual([])
    })

    it('refuses a Turn budget limit above the highest the API accepts, and names it', async () => {
      const requests = recordRequests()
      const { user } = await openForm()
      await openTechnical(user)
      const outputTokens = screen.getByLabelText('Output tokens per model call')

      await user.clear(outputTokens)
      await user.type(outputTokens, '3000000000')
      await user.type(note(), 'No limit.')
      await user.click(save())

      expect(outputTokens).toBeInvalid()
      expect(outputTokens).toHaveAccessibleDescription('Enter a whole number of at most 1,000,000.')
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
