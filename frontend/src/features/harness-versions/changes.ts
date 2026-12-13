import type { HarnessDraft, HarnessVersion } from './api.ts'
import { BUDGET_KEYS, numberIn, type BudgetText } from './draft.ts'
import { FIELD_LABELS, explanationText } from './fieldLabels.ts'
import { inToolOrder, toolName } from '@/shared/lib/toolNames.ts'

/** One thing a draft does differently from the version it is made from. */
export interface Change {
  /** The Tool or the field that changed: unique in a list of changes. */
  readonly key: string
  readonly text: string
}

const TEXT_FIELDS = ['system_prompt', 'turn_message_template', 'no_tool_call_reminder'] as const

/**
 * Everything a new version changes from `source` (#221, research design §25): each Tool switched on
 * or off, each text and each setting is one change. The name is not one. `budget` is the Turn budget
 * as typed, so a limit that was emptied is listed too.
 */
export function changesFrom(
  source: HarnessVersion,
  draft: HarnessDraft,
  budget: BudgetText,
): Change[] {
  return [
    ...TEXT_FIELDS.filter((field) => draft[field] !== source[field]).map((field) => ({
      key: field,
      text: `${FIELD_LABELS[field]}: edited`,
    })),
    ...setting('tool_call_protocol', source.tool_call_protocol, draft.tool_call_protocol),
    ...setting(
      'explanation_sentence_version',
      explanationText(source.explanation_sentence_version),
      explanationText(draft.explanation_sentence_version),
    ),
    ...setting(
      'temperature',
      source.temperature ?? 'Provider default',
      draft.temperature ?? 'Provider default',
    ),
    ...setting(
      'reasoning_effort',
      source.reasoning_effort ?? 'Not sent',
      draft.reasoning_effort ?? 'Not sent',
    ),
    ...toolChanges(source.tools, draft.tools),
    ...BUDGET_KEYS.flatMap((key) =>
      setting(key, source.turn_budget[key], numberIn(budget[key]) ?? 'empty'),
    ),
  ]
}

function setting(
  field: keyof typeof FIELD_LABELS,
  before: string | number,
  after: string | number,
): Change[] {
  if (before === after) return []
  return [{ key: field, text: `${FIELD_LABELS[field]}: ${String(before)} → ${String(after)}` }]
}

function toolChanges(before: readonly string[], after: readonly string[]): Change[] {
  return inToolOrder([...before, ...after])
    .filter((tool) => before.includes(tool) !== after.includes(tool))
    .map((tool) => ({
      key: `tool:${tool}`,
      text: `${toolName(tool)}: switched ${after.includes(tool) ? 'on' : 'off'}`,
    }))
}
