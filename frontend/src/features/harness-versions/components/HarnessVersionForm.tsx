import { useId, useState, type ReactElement, type ReactNode } from 'react'
import {
  type HarnessDraft,
  type HarnessVersion,
  type TurnBudget,
  useCreateHarnessVersion,
} from '../api.ts'
import { ApiError } from '@/shared/api/client.ts'
import { zNewHarnessVersionRequest } from '@/shared/api/contract.ts'
import { Button } from '@/shared/ui/button.tsx'
import { Input } from '@/shared/ui/input.tsx'
import { Label } from '@/shared/ui/label.tsx'
import { NativeSelect, NativeSelectOption } from '@/shared/ui/native-select.tsx'
import { Textarea } from '@/shared/ui/textarea.tsx'
import { changesFrom } from '../changes.ts'
import {
  BUDGET_KEYS,
  MAX_LENGTH,
  budgetText,
  checkNewVersion,
  draftFrom,
  EXPLANATION_SENTENCE_VERSION,
  numberIn,
} from '../draft.ts'
import { FIELD_LABELS } from '../fieldLabels.ts'
import { ChangesPanel } from './ChangesPanel.tsx'
import { ExplanationSwitch } from './ExplanationSwitch.tsx'
import { ToolSwitches } from './ToolSwitches.tsx'

const { tool_call_protocol: zProtocol, reasoning_effort: zReasoningEffort } =
  zNewHarnessVersionRequest.shape

/** What a control needs to announce what is wrong with its field. */
interface FieldErrorProps {
  'aria-invalid'?: true
  'aria-describedby'?: string
}

/** A labelled control; `error` (what is wrong with this field) is shown under it. */
function Field({
  label,
  error,
  children,
}: Readonly<{
  label: string
  error?: string | undefined
  children: (id: string, errorProps: FieldErrorProps) => ReactNode
}>) {
  const id = useId()
  const errorId = useId()
  const errorProps: FieldErrorProps =
    error === undefined ? {} : { 'aria-invalid': true, 'aria-describedby': errorId }
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children(id, errorProps)}
      {error !== undefined && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * "New version from this" (product design §7): the version's fields, pre-filled and editable, and
 * the required "what changed and why" note. Saving checks the fields with the API contract's schema
 * and shows what is wrong at each field; then it stores a new version. `source` never changes. A
 * panel beside the fields lists what changed so far (#221).
 */
export function HarnessVersionForm({
  source,
  onSaved,
  onCancel,
  children,
}: Readonly<{
  source: HarnessVersion
  onSaved: (saved: HarnessVersion) => void
  onCancel: () => void
  /** Rendered under the fields with the current draft, e.g. the preview. */
  children?: (draft: HarnessDraft) => ReactNode
}>): ReactElement {
  // The draft holds the last valid number of each Turn budget limit (for the preview); `budget`
  // holds what is typed, so an emptied field stays empty instead of becoming 0.
  const [draft, setDraft] = useState<HarnessDraft>(() => draftFrom(source))
  const [budget, setBudget] = useState(() => budgetText(source.turn_budget))
  const [note, setNote] = useState('')
  // Problems show from the first save on, and update as the fields change.
  const [saveTried, setSaveTried] = useState(false)
  const create = useCreateHarnessVersion()
  const noteHintId = useId()
  const title = `New version from ${source.name}`
  const checked = checkNewVersion(draft, budget, source.id, note)
  /** What is wrong with the field at `path`: by the contract's schema, else as the API refused it. */
  const problem = (path: string): string | undefined =>
    (saveTried && !checked.ok ? checked.problems.get(path) : undefined) ??
    (create.error instanceof ApiError ? create.error.fieldMessage(path) : undefined)
  const noteProblem = problem('change_note')

  const set = <K extends keyof HarnessDraft>(key: K, value: HarnessDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }
  const setLimit = (key: keyof TurnBudget, text: string) => {
    setBudget((current) => ({ ...current, [key]: text }))
    setDraft((current) => ({
      ...current,
      turn_budget: { ...current.turn_budget, [key]: numberIn(text) ?? current.turn_budget[key] },
    }))
  }

  function save(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaveTried(true)
    if (checked.ok) create.mutate(checked.version, { onSuccess: onSaved })
  }

  return (
    <form
      aria-label={title}
      onSubmit={save}
      noValidate
      className="grid gap-4 rounded-lg border p-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-x-6"
    >
      <div className="flex min-w-0 flex-col gap-4">
        <h2 className="font-heading text-lg font-medium">{title}</h2>
        <Field label={FIELD_LABELS.name} error={problem('name')}>
          {(id, errorProps) => (
            <Input
              id={id}
              {...errorProps}
              maxLength={MAX_LENGTH.name}
              value={draft.name}
              onChange={(e) => set('name', e.target.value)}
            />
          )}
        </Field>
        <Field label={FIELD_LABELS.system_prompt} error={problem('system_prompt')}>
          {(id, errorProps) => (
            <Textarea
              id={id}
              {...errorProps}
              rows={8}
              className="font-mono"
              maxLength={MAX_LENGTH.system_prompt}
              value={draft.system_prompt}
              onChange={(e) => set('system_prompt', e.target.value)}
            />
          )}
        </Field>
        <Field label={FIELD_LABELS.turn_message_template} error={problem('turn_message_template')}>
          {(id, errorProps) => (
            <Textarea
              id={id}
              {...errorProps}
              rows={5}
              className="font-mono"
              maxLength={MAX_LENGTH.turn_message_template}
              value={draft.turn_message_template}
              onChange={(e) => set('turn_message_template', e.target.value)}
            />
          )}
        </Field>
        <p className="-mt-2 text-xs text-muted-foreground">
          Placeholders: {'{fen}'}, {'{side_to_move}'}, {'{move_number}'}, {'{opponent_last_move}'}.
          A Note, if the Agent wrote one, follows the message.
        </p>
        <Field label={FIELD_LABELS.no_tool_call_reminder} error={problem('no_tool_call_reminder')}>
          {(id, errorProps) => (
            <Textarea
              id={id}
              {...errorProps}
              rows={2}
              className="font-mono"
              maxLength={MAX_LENGTH.no_tool_call_reminder}
              value={draft.no_tool_call_reminder}
              onChange={(e) => set('no_tool_call_reminder', e.target.value)}
            />
          )}
        </Field>
        <div className="grid grid-cols-3 gap-4">
          <Field label={FIELD_LABELS.tool_call_protocol}>
            {(id) => (
              <NativeSelect
                id={id}
                value={draft.tool_call_protocol}
                onChange={(e) => {
                  const protocol = zProtocol.safeParse(e.target.value)
                  if (protocol.success) set('tool_call_protocol', protocol.data)
                }}
              >
                <NativeSelectOption value="native">native</NativeSelectOption>
                <NativeSelectOption value="text">text</NativeSelectOption>
              </NativeSelect>
            )}
          </Field>
          <Field label={FIELD_LABELS.temperature} error={problem('temperature')}>
            {(id, errorProps) => (
              <Input
                id={id}
                {...errorProps}
                type="number"
                min={0}
                max={2}
                step={0.1}
                placeholder="Provider default"
                value={draft.temperature ?? ''}
                onChange={(e) => {
                  // Empty is "Provider default" (`null`). Text that is not a number keeps the last
                  // valid temperature, never a silent null.
                  const value = e.target.value.trim() === '' ? null : numberIn(e.target.value)
                  if (value !== undefined) set('temperature', value)
                }}
              />
            )}
          </Field>
          <Field label={FIELD_LABELS.reasoning_effort}>
            {(id) => (
              <NativeSelect
                id={id}
                value={draft.reasoning_effort ?? ''}
                onChange={(e) => {
                  const effort = zReasoningEffort.safeParse(e.target.value || null)
                  if (effort.success) set('reasoning_effort', effort.data)
                }}
              >
                <NativeSelectOption value="">Not sent</NativeSelectOption>
                <NativeSelectOption value="low">low</NativeSelectOption>
                <NativeSelectOption value="medium">medium</NativeSelectOption>
                <NativeSelectOption value="high">high</NativeSelectOption>
              </NativeSelect>
            )}
          </Field>
        </div>
        <ExplanationSwitch
          isOn={draft.explanation_sentence_version != null}
          onToggle={(isOn) => {
            // Under `native` no Model wrote an Explanation beside its tool call (ADR-0037).
            setDraft((current) =>
              isOn
                ? {
                    ...current,
                    explanation_sentence_version: EXPLANATION_SENTENCE_VERSION,
                    tool_call_protocol: 'text',
                  }
                : { ...current, explanation_sentence_version: null },
            )
          }}
        />
        <ToolSwitches chosen={draft.tools} onChange={(tools) => set('tools', tools)} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Turn budget (limits per Turn)</legend>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            {BUDGET_KEYS.map((key) => (
              <Field key={key} label={FIELD_LABELS[key]} error={problem(`turn_budget.${key}`)}>
                {(id, errorProps) => (
                  <Input
                    id={id}
                    {...errorProps}
                    type="number"
                    min={1}
                    step={1}
                    className="tabular-nums"
                    value={budget[key]}
                    onChange={(e) => {
                      setLimit(key, e.target.value)
                    }}
                  />
                )}
              </Field>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="min-w-0 self-start lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <ChangesPanel sourceName={source.name} changes={changesFrom(source, draft, budget)} />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <Field label="What changed and why">
          {(id) => (
            <Textarea
              id={id}
              rows={3}
              required
              aria-invalid={noteProblem !== undefined || undefined}
              aria-describedby={noteHintId}
              maxLength={MAX_LENGTH.change_note}
              value={note}
              onChange={(e) => {
                setNote(e.target.value)
              }}
            />
          )}
        </Field>
        <p
          id={noteHintId}
          className={
            noteProblem !== undefined
              ? '-mt-2 text-xs text-destructive'
              : '-mt-2 text-xs text-muted-foreground'
          }
        >
          {noteProblem ?? 'Required. It records the reasoning behind this version.'}
        </p>
        {children?.(draft)}
        {create.isError && (
          <p role="alert" className="text-sm text-destructive">
            {create.error.message}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={create.isPending}>
            Save new version
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </form>
  )
}
