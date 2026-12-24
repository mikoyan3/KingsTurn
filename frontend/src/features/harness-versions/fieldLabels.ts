import type { HarnessDraft, TurnBudget } from './api.ts'

/** A field the form edits and the comparison shows, apart from the Tools. */
type LabelledField = Exclude<keyof HarnessDraft, 'tools' | 'turn_budget'> | keyof TurnBudget

/** What the form, the list of changes and the comparison call each field. */
export const FIELD_LABELS = {
  system_prompt: 'System prompt',
  turn_message_template: 'Turn message template',
  no_tool_call_reminder: 'Reminder when no tool is called',
  name: 'Name',
  tool_call_protocol: 'Tool-call protocol',
  temperature: 'Temperature',
  reasoning_effort: 'Reasoning effort',
  max_model_calls: 'Model calls',
  max_output_tokens: 'Output tokens per model call',
  max_illegal_move_attempts: 'Illegal move attempts',
  max_malformed_tool_calls: 'Malformed tool calls',
  max_note_chars: 'Note characters',
  explanation_sentence_version: 'Explanation',
} as const satisfies Record<LabelledField, string>

/** The plain word for the temperature where the reader sets or sums up a setup (product design §11). */
export const RANDOMNESS_LABEL = 'Randomness'

/** The label of a field the API names; one this file does not know keeps its real name. */
export function fieldLabel(field: string): string {
  return isLabelled(field) ? FIELD_LABELS[field] : field
}

function isLabelled(field: string): field is LabelledField {
  return Object.hasOwn(FIELD_LABELS, field)
}

/** The Explanation setting in words (#222): which sentence a version asks with, or that it does not. */
export function explanationText(sentenceVersion: number | null | undefined): string {
  return sentenceVersion == null ? 'not asked' : `asked with sentence ${String(sentenceVersion)}`
}
