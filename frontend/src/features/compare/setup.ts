/**
 * The settings Compare sets side by side (#223, research design §33.12): Final mix's five plain
 * rows first, then the rest of what a Harness version fixes, and the Experiment's opening suite,
 * under "Technical details". A setting differs when its value is not the same for every choice.
 */
import type { Choice } from './selection.ts'
import { inToolOrder, SUBMIT_MOVE, TOOL_COUNT, toolName } from '@/shared/lib/toolNames.ts'
import { modelName } from '@/shared/lib/modelNames.ts'
import { formatNumber } from '@/shared/lib/format.ts'

/** How a setting's value is shown: plain text, a prompt shown in full, or the Tools in a phrase. */
type SettingKind = 'text' | 'prompt' | 'tools'

export type Setting = Readonly<{
  label: string
  kind: SettingKind
  /** Whether it waits under "Technical details" rather than being one of Final mix's rows. */
  technical: boolean
  /** The glossary term `label` puts in plain words, for its tooltip (research design §33.3). */
  exact?: string
  value: (choice: Choice) => string
}>

/** A value the Harness leaves to the Model, as the API's `null` means. */
const MODEL_DEFAULT = 'Model default'

function setting(
  technical: boolean,
  label: string,
  kind: SettingKind,
  value: Setting['value'],
): Setting {
  return { label, kind, technical, value }
}

const plain = setting.bind(null, false)
const technical = setting.bind(null, true)

export const SETTINGS: readonly Setting[] = [
  plain('Model', 'text', ({ agent }) => modelName(agent)),
  // Compared as a set, in the Tool server's order; shown as a phrase (`toolsPhrase`).
  plain('Tools', 'tools', ({ agent }) => inToolOrder(agent.harness_version.tools).join(', ')),
  {
    ...plain('Asked to explain', 'text', ({ agent }) => {
      const sentence = agent.harness_version.explanation_sentence_version
      return sentence === null ? 'No' : `Yes, with sentence ${String(sentence)}`
    }),
    exact: 'Explanation',
  },
  plain(
    'Randomness',
    'text',
    ({ agent }) => agent.harness_version.temperature?.toString() ?? MODEL_DEFAULT,
  ),
  plain('Prompt', 'prompt', ({ agent }) => agent.harness_version.system_prompt),
  technical('Turn message', 'prompt', ({ agent }) => agent.harness_version.turn_message_template),
  technical(
    'Reminder when no tool is called',
    'prompt',
    ({ agent }) => agent.harness_version.no_tool_call_reminder,
  ),
  technical('Tool-call protocol', 'text', ({ agent }) => agent.harness_version.tool_call_protocol),
  technical(
    'Reasoning effort',
    'text',
    ({ agent }) => agent.harness_version.reasoning_effort ?? MODEL_DEFAULT,
  ),
  budget('Model calls per turn', 'max_model_calls'),
  budget('Output tokens per model call', 'max_output_tokens'),
  budget('Illegal move attempts allowed', 'max_illegal_move_attempts'),
  budget('Malformed tool calls allowed', 'max_malformed_tool_calls'),
  budget('Note characters', 'max_note_chars'),
  technical('Opening suite', 'text', ({ experiment }) => experiment.opening_suite),
]

type BudgetField = keyof Choice['agent']['harness_version']['turn_budget']

function budget(label: string, field: BudgetField): Setting {
  return technical(label, 'text', ({ agent }) =>
    formatNumber(agent.harness_version.turn_budget[field]),
  )
}

/** Whether `setting` has more than one value among `choices`. */
export function differs(setting: Setting, choices: readonly Choice[]): boolean {
  return new Set(choices.map(setting.value)).size > 1
}

/**
 * The Tools in one phrase, as Final mix says them: "3 of 9, including see the board and test a
 * move", naming the first two after "Play a move" in the Tool server's order; "Play a move only"
 * when there is no other.
 */
export function toolsPhrase(tools: readonly string[]): string {
  const offered = inToolOrder(tools)
  const [first, second] = offered
    .filter((tool) => tool !== SUBMIT_MOVE)
    .map((tool) => toolName(tool).toLowerCase())
  if (first === undefined) return 'Play a move only'
  const named = second === undefined ? first : `${first} and ${second}`
  // A Tool newer than this build is in the list but not in the count of all Tools.
  const count = Math.min(offered.length, TOOL_COUNT)
  return `${String(count)} of ${String(TOOL_COUNT)}, including ${named}`
}

/**
 * A prompt's lines, each marked when another choice's prompt lacks it. Lines are compared whole,
 * so a reworded line is marked in both prompts; with several choices this stays readable where a
 * line-by-line diff of two would not.
 */
export function promptLines(
  setting: Setting,
  choice: Choice,
  choices: readonly Choice[],
): { line: string; differs: boolean }[] {
  const others = choices
    .filter(({ key }) => key !== choice.key)
    .map((other) => new Set(setting.value(other).split('\n')))
  return setting
    .value(choice)
    .split('\n')
    .map((line) => ({ line, differs: others.some((lines) => !lines.has(line)) }))
}

/** Final mix's heading: "2 things differ", "1 thing differs", "Nothing differs". */
export function differencesText(count: number): string {
  if (count === 0) return 'Nothing differs'
  return count === 1 ? '1 thing differs' : `${String(count)} things differ`
}
