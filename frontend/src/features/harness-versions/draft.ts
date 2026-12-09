import type { z } from 'zod'
import { zNewHarnessVersionRequest } from '@/shared/api/contract.ts'
import type { HarnessDraft, HarnessVersion } from './api.ts'

const fields = zNewHarnessVersionRequest.shape

/** A text field's longest accepted length, as the API contract declares it (`undefined`: none). */
function maxLengthOf(field: z.ZodString): number | undefined {
  return field.maxLength ?? undefined
}

/**
 * The longest text each form field accepts, read from the generated API contract so the form and
 * the API's limits (#152, recorded in experiments.md) cannot drift apart.
 */
export const MAX_LENGTH = {
  name: maxLengthOf(fields.name),
  system_prompt: maxLengthOf(fields.system_prompt),
  turn_message_template: maxLengthOf(fields.turn_message_template),
  no_tool_call_reminder: maxLengthOf(fields.no_tool_call_reminder),
  change_note: maxLengthOf(fields.change_note),
}

/**
 * Every Tool set the backend serves (`adapters/mcp/server.py` STANDARD_TOOL_SETS): each base set
 * alone and with the optional layers. The API refuses any other name.
 */
export const TOOL_SETS = ['bare', 'observe', 'calculate'].flatMap((base) =>
  ['', '+memory', '+book', '+memory+book'].map((layers) => `${base}${layers}`),
)

/** The name suggested for a version made from `name`: `…-v2` becomes `…-v3`, else `-v2` is added. */
export function nextVersionName(name: string): string {
  const [, stem, number] = /^(.*-v)(\d+)$/.exec(name) ?? []
  return stem !== undefined && number !== undefined ? `${stem}${Number(number) + 1}` : `${name}-v2`
}

/** The form's starting point for "New version from this": the version's fields, renamed. */
export function draftFrom(version: HarnessVersion): HarnessDraft {
  return {
    name: nextVersionName(version.name),
    system_prompt: version.system_prompt,
    turn_message_template: version.turn_message_template,
    no_tool_call_reminder: version.no_tool_call_reminder,
    tool_set: version.tool_set,
    tool_call_protocol: version.tool_call_protocol,
    temperature: version.temperature,
    reasoning_effort: version.reasoning_effort,
    turn_budget: { ...version.turn_budget },
  }
}
