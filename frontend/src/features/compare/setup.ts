/**
 * The settings Compare sets side by side (#223): everything a Harness version fixes, the Model, and
 * the Experiment's opening suite. A setting differs when its value is not the same for every choice.
 */
import type { Choice } from './selection.ts'

/** How a setting's value is shown: plain text, or a prompt shown in full. */
export type SettingKind = 'text' | 'prompt'

export type Setting = Readonly<{
  label: string
  kind: SettingKind
  value: (choice: Choice) => string
}>

/** A value the Harness leaves to the Model, as the API's `null` means. */
const MODEL_DEFAULT = 'Model default'

export const SETTINGS: readonly Setting[] = [
  { label: 'Model', kind: 'text', value: ({ agent }) => agent.model },
  {
    label: 'System prompt',
    kind: 'prompt',
    value: ({ agent }) => agent.harness_version.system_prompt,
  },
  {
    label: 'Turn message',
    kind: 'prompt',
    value: ({ agent }) => agent.harness_version.turn_message_template,
  },
  {
    label: 'Reminder when no tool is called',
    kind: 'prompt',
    value: ({ agent }) => agent.harness_version.no_tool_call_reminder,
  },
  { label: 'Tools', kind: 'text', value: ({ agent }) => agent.harness_version.tools.join(', ') },
  {
    label: 'Tool-call protocol',
    kind: 'text',
    value: ({ agent }) => agent.harness_version.tool_call_protocol,
  },
  {
    label: 'Asked to explain',
    kind: 'text',
    value: ({ agent }) => {
      const sentence = agent.harness_version.explanation_sentence_version
      return sentence === null ? 'No' : `Yes, with sentence ${String(sentence)}`
    },
  },
  {
    label: 'Temperature',
    kind: 'text',
    value: ({ agent }) => agent.harness_version.temperature?.toString() ?? MODEL_DEFAULT,
  },
  {
    label: 'Reasoning effort',
    kind: 'text',
    value: ({ agent }) => agent.harness_version.reasoning_effort ?? MODEL_DEFAULT,
  },
  budget('Model calls per Turn', 'max_model_calls'),
  budget('Output tokens per model call', 'max_output_tokens'),
  budget('Illegal move attempts allowed', 'max_illegal_move_attempts'),
  budget('Malformed tool calls allowed', 'max_malformed_tool_calls'),
  budget('Note characters', 'max_note_chars'),
  { label: 'Opening suite', kind: 'text', value: ({ experiment }) => experiment.opening_suite },
]

type BudgetField = keyof Choice['agent']['harness_version']['turn_budget']

function budget(label: string, field: BudgetField): Setting {
  return {
    label,
    kind: 'text',
    value: ({ agent }) => agent.harness_version.turn_budget[field].toLocaleString('en-US'),
  }
}

/** Whether `setting` has more than one value among `choices`. */
export function differs(setting: Setting, choices: readonly Choice[]): boolean {
  return new Set(choices.map(setting.value)).size > 1
}

/** "4 settings differ", "1 setting differs", "No setting differs". */
export function differencesText(count: number): string {
  if (count === 0) return 'No setting differs'
  return count === 1 ? '1 setting differs' : `${String(count)} settings differ`
}
