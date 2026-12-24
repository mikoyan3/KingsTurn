import type { HarnessDraft, HarnessVersion } from './api.ts'
import { BUDGET_KEYS, type BudgetText } from './draft.ts'
import { FIELD_LABELS, RANDOMNESS_LABEL } from './fieldLabels.ts'
import { inToolOrder, toolName } from '@/shared/lib/toolNames.ts'
import { typedWholeNumber } from '@/shared/lib/typedNumber.ts'

/** One thing a draft does differently from the version it is made from. */
export interface Change {
  /** The Tool or the field that changed: unique in a list of changes. */
  readonly key: string
  readonly text: string
}

/** Each text field and Final mix's words for editing it. */
const TEXT_FIELDS = [
  ['system_prompt', 'Edited the prompt'],
  ['turn_message_template', 'Edited the turn message template'],
  ['no_tool_call_reminder', 'Edited the reminder'],
] as const

/**
 * Everything a new version changes from `source` (#221, research design §25), in Final mix's words
 * (§33.10): each Tool switched on or off, each text and each setting is one change. The name is not
 * one. `budget` is the Turn budget as typed, so a limit that was emptied is listed too.
 */
export function changesFrom(
  source: HarnessVersion,
  draft: HarnessDraft,
  budget: BudgetText,
): Change[] {
  return [
    ...TEXT_FIELDS.filter(([field]) => draft[field] !== source[field]).map(([key, text]) => ({
      key,
      text,
    })),
    ...setting('tool_call_protocol', source.tool_call_protocol, draft.tool_call_protocol),
    ...explanationChange(source, draft),
    ...setting(
      'temperature',
      source.temperature ?? "the provider's default",
      draft.temperature ?? "the provider's default",
      RANDOMNESS_LABEL,
    ),
    ...(draft.reasoning_effort === null && source.reasoning_effort !== null
      ? [{ key: 'reasoning_effort', text: 'Reasoning effort is no longer sent' }]
      : setting('reasoning_effort', source.reasoning_effort ?? '', draft.reasoning_effort ?? '')),
    ...toolChanges(source.tools, draft.tools),
    ...BUDGET_KEYS.flatMap((key) => setting(key, source.turn_budget[key], typedLimit(budget[key]))),
  ]
}

/** A Turn budget field as a change names it: its number, else the text that is none. */
function typedLimit(text: string): number | string {
  return typedWholeNumber(text) ?? (text === '' ? 'empty' : text)
}

/** "<Label> is now <value>", when the value changed. */
function setting(
  field: keyof typeof FIELD_LABELS,
  before: string | number,
  after: string | number,
  label: string = FIELD_LABELS[field],
): Change[] {
  if (before === after) return []
  return [{ key: field, text: `${label} is now ${String(after)}` }]
}

function explanationChange(source: HarnessVersion, draft: HarnessDraft): Change[] {
  const before = source.explanation_sentence_version ?? null
  const after = draft.explanation_sentence_version ?? null
  if (before === after) return []
  const text =
    after === null
      ? 'No longer asks for an explanation'
      : before === null
        ? 'Now asks for an explanation'
        : `Asks for an explanation with sentence ${String(after)}`
  return [{ key: 'explanation_sentence_version', text }]
}

function toolChanges(before: readonly string[], after: readonly string[]): Change[] {
  return inToolOrder([...before, ...after])
    .filter((tool) => before.includes(tool) !== after.includes(tool))
    .map((tool) => ({
      key: `tool:${tool}`,
      text: `${after.includes(tool) ? 'Added' : 'Removed'} '${toolName(tool)}'`,
    }))
}
