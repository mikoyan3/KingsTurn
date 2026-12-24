import type { z } from 'zod'
import { zNewHarnessVersionRequest } from '@/shared/api/contract.ts'
import { formatNumber } from '@/shared/lib/format.ts'
import type {
  HarnessDraft,
  HarnessVersion,
  NewHarnessVersion,
  OfferableTool,
  StartingValues,
  ToolSet,
  TurnBudget,
} from './api.ts'

const fields = zNewHarnessVersionRequest.shape
const budgetFields = fields.turn_budget.shape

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
 * `tools` with `tool` switched on or off, in the order of `served`. A Tool that is no longer served
 * stays at the end, so only the researcher removes it.
 */
export function withTool(
  tools: readonly string[],
  tool: string,
  isOn: boolean,
  served: readonly OfferableTool[],
): string[] {
  const chosen = isOn ? [...tools, tool] : tools.filter((name) => name !== tool)
  return inServedOrder(chosen, served)
}

/** `chosen` in the order of `served`; a Tool that is no longer served stays at the end. */
function inServedOrder(chosen: readonly string[], served: readonly OfferableTool[]): string[] {
  const names = served.map(({ name }) => name)
  return [
    ...names.filter((name) => chosen.includes(name)),
    ...chosen.filter((name) => !names.includes(name)),
  ]
}

/**
 * The three base sets of ADR-0009 with Final mix's words for their buttons (research design §33.19).
 * Every other preset is one of them with optional layers.
 */
export const BASE_SETS = [
  { name: 'bare', label: 'Move only' },
  { name: 'observe', label: 'See the board' },
  { name: 'calculate', label: 'See and test moves' },
] as const

/** The core Tools: those in any base set the API serves. The others are optional layers. */
function coreTools(presets: readonly ToolSet[]): Set<string> {
  const bases: readonly string[] = BASE_SETS.map(({ name }) => name)
  return new Set(
    presets
      .filter(({ name }) => bases.includes(name))
      .flatMap(({ tools }) => tools.map(({ name }) => name)),
  )
}

/** Whether the core Tools of `tools` are exactly those of `base`. */
export function hasBase(
  tools: readonly string[],
  base: ToolSet,
  presets: readonly ToolSet[],
): boolean {
  const core = coreTools(presets)
  const chosenCore = tools.filter((name) => core.has(name))
  return (
    chosenCore.length === base.tools.length &&
    base.tools.every(({ name }) => chosenCore.includes(name))
  )
}

/** `tools` with its core Tools set to those of `base`; the optional layers stay as they are. */
export function withBase(
  tools: readonly string[],
  base: ToolSet,
  presets: readonly ToolSet[],
  served: readonly OfferableTool[],
): string[] {
  const core = coreTools(presets)
  return inServedOrder(
    [...base.tools.map(({ name }) => name), ...tools.filter((name) => !core.has(name))],
    served,
  )
}

/** The preset with exactly these `tools`; `undefined` for a custom choice. */
export function presetOf(
  tools: readonly string[],
  presets: readonly ToolSet[],
): ToolSet | undefined {
  return presets.find(
    (preset) =>
      preset.tools.length === tools.length &&
      preset.tools.every(({ name }) => tools.includes(name)),
  )
}

/**
 * The draft with the Explanation asked for or not. Asking also sets the `text` protocol: under
 * `native` no Model wrote an Explanation beside its tool call (ADR-0037).
 */
export function withExplanation(draft: HarnessDraft, isAsked: boolean): HarnessDraft {
  return isAsked
    ? {
        ...draft,
        explanation_sentence_version: EXPLANATION_SENTENCE_VERSION,
        tool_call_protocol: 'text',
      }
    : { ...draft, explanation_sentence_version: null }
}

/** The name suggested for a version made from `name`: `…-v2` becomes `…-v3`, else `-v2` is added. */
function nextVersionName(name: string): string {
  const [, stem, number] = /^(.*-v)(\d+)$/.exec(name) ?? []
  return stem !== undefined && number !== undefined ? `${stem}${Number(number) + 1}` : `${name}-v2`
}

/** The Explanation sentence a version that asks for one is given: the newest the API accepts. */
const EXPLANATION_SENTENCE_VERSION = 1 satisfies NonNullable<
  HarnessDraft['explanation_sentence_version']
>

/** How many served Tools are on, counting those always offered. */
export function onCount(chosen: readonly string[], served: readonly OfferableTool[]): number {
  return served.filter((tool) => tool.always_offered || chosen.includes(tool.name)).length
}

/** The temperature range the API accepts, for the Randomness slider. */
export const TEMPERATURE_RANGE = (() => {
  const temperature = fields.temperature.unwrap()
  return { min: temperature.minValue ?? 0, max: temperature.maxValue ?? 2 }
})()

/** The temperature the slider stands at while the provider's default is used. */
export const MIDDLE_TEMPERATURE = (TEMPERATURE_RANGE.min + TEMPERATURE_RANGE.max) / 2

/**
 * The form's starting point for a setup built from zero (research design §33.20): the starting
 * values the API serves, as they are.
 */
export function draftFromStart(start: StartingValues): HarnessDraft {
  return { ...start, tools: [...start.tools], turn_budget: { ...start.turn_budget } }
}

/** The form's starting point for "New version from this": the version's fields, renamed. */
export function draftFrom(version: HarnessVersion): HarnessDraft {
  return {
    // The generated contract accepts every sentence the API serves, so this never throws.
    explanation_sentence_version: fields.explanation_sentence_version.parse(
      version.explanation_sentence_version,
    ),
    name: nextVersionName(version.name),
    system_prompt: version.system_prompt,
    turn_message_template: version.turn_message_template,
    no_tool_call_reminder: version.no_tool_call_reminder,
    tools: [...version.tools],
    tool_call_protocol: version.tool_call_protocol,
    temperature: version.temperature,
    reasoning_effort: version.reasoning_effort,
    turn_budget: { ...version.turn_budget },
  }
}

/** The text of each Turn budget field as typed: an empty field stays empty, never `0`. */
export type BudgetText = Readonly<Record<keyof TurnBudget, string>>

/** The Turn budget limits, in the order the form shows them: the API contract's own. */
export const BUDGET_KEYS: readonly (keyof TurnBudget)[] = fields.turn_budget.keyof().options

/** `value(key)` for each Turn budget limit. */
function eachLimit<T>(value: (key: keyof TurnBudget) => T): Record<keyof TurnBudget, T> {
  return {
    max_model_calls: value('max_model_calls'),
    max_output_tokens: value('max_output_tokens'),
    max_illegal_move_attempts: value('max_illegal_move_attempts'),
    max_malformed_tool_calls: value('max_malformed_tool_calls'),
    max_note_chars: value('max_note_chars'),
  }
}

/** The Turn budget fields' starting text. */
export function budgetText(budget: TurnBudget): BudgetText {
  return eachLimit((key) => String(budget[key]))
}

/**
 * A number field's text as a number: `undefined` when it is empty or not a number, so the schema
 * refuses it instead of reading `0`.
 */
export function numberIn(text: string): number | undefined {
  if (text.trim() === '') return undefined
  const value = Number(text)
  return Number.isFinite(value) ? value : undefined
}

/** A new version the API contract accepts, or what is wrong with each refused field, by its path. */
type CheckedVersion =
  | { readonly ok: true; readonly version: NewHarnessVersion }
  | { readonly ok: false; readonly problems: ReadonlyMap<string, string> }

/**
 * The form's fields checked with the generated API contract's schema for a new version
 * (`NewHarnessVersionRequest`), so the form refuses what the API would and names the field. The
 * Change note is checked without its surrounding blanks, as the API checks it.
 */
export function checkNewVersion(
  draft: HarnessDraft,
  budget: BudgetText,
  basedOnId: string | null,
  changeNote: string,
): CheckedVersion {
  // Without a source (a setup built from zero, §33.20) the version is sent without `based_on_id`.
  const checked = zNewHarnessVersionRequest.safeParse({
    ...draft,
    turn_budget: eachLimit((key) => numberIn(budget[key])),
    ...(basedOnId === null ? {} : { based_on_id: basedOnId }),
    change_note: changeNote.trim(),
  })
  if (checked.success) return { ok: true, version: checked.data }
  const problems = new Map<string, string>()
  for (const issue of checked.error.issues) {
    const path = issue.path.map(String).join('.')
    if (!problems.has(path)) problems.set(path, problemWith(issue))
  }
  return { ok: false, problems }
}

/**
 * The sentence the form shows for a refused field: its own for the note, the Turn budget and a name
 * with a tab or line break (#190), where the schema's message would show its pattern.
 */
function problemWith({ path, message, code }: z.core.$ZodIssue): string {
  const [field, limit] = path
  if (field === 'name' && code === 'invalid_format') {
    return 'Write the name on one line, without tabs.'
  }
  if (field === 'change_note') return 'Write what changed and why before saving.'
  if (field === 'turn_budget' && isLimit(limit)) {
    const { minValue: least, maxValue: most } = budgetFields[limit]
    if (code === 'too_big' && most !== null) {
      return `Enter a whole number of at most ${formatNumber(most)}.`
    }
    return least === null ? 'Enter a whole number.' : `Enter a whole number of at least ${least}.`
  }
  return message
}

function isLimit(key: PropertyKey | undefined): key is keyof TurnBudget {
  return typeof key === 'string' && Object.hasOwn(budgetFields, key)
}
