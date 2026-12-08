import { useId, useState, type ReactNode } from 'react'
import type { TurnBudget } from '@/api/experiments.ts'
import {
  type HarnessDraft,
  type HarnessVersion,
  useCreateHarnessVersion,
} from '@/api/harnessVersions.ts'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select.tsx'
import { Textarea } from '@/components/ui/textarea.tsx'
import { TOOL_SETS, draftFrom } from './draft.ts'

const BUDGET_FIELDS: { key: keyof TurnBudget; label: string }[] = [
  { key: 'max_model_calls', label: 'Model calls' },
  { key: 'max_output_tokens', label: 'Output tokens per model call' },
  { key: 'max_illegal_move_attempts', label: 'Illegal move attempts' },
  { key: 'max_malformed_tool_calls', label: 'Malformed tool calls' },
  { key: 'max_note_chars', label: 'Note characters' },
]

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
    </div>
  )
}

/** An empty field is `null` ("Provider default"); text that is not a number is `undefined`. */
function numberOrNull(text: string): number | null | undefined {
  if (text.trim() === '') return null
  const value = Number(text)
  return Number.isFinite(value) ? value : undefined
}

/**
 * "New version from this" (product design §7): the version's fields, pre-filled and editable, and
 * the required "what changed and why" note. Saving stores a new version; `source` never changes.
 */
export function HarnessVersionForm({
  source,
  onSaved,
  onCancel,
  children,
}: {
  source: HarnessVersion
  onSaved: (saved: HarnessVersion) => void
  onCancel: () => void
  /** Rendered under the fields with the current draft, e.g. the preview. */
  children?: (draft: HarnessDraft) => ReactNode
}) {
  const [draft, setDraft] = useState<HarnessDraft>(() => draftFrom(source))
  const [note, setNote] = useState('')
  const [noteMissing, setNoteMissing] = useState(false)
  const create = useCreateHarnessVersion()
  const noteHintId = useId()
  const title = `New version from ${source.name}`

  const set = <K extends keyof HarnessDraft>(key: K, value: HarnessDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }))
  const setBudget = (key: keyof TurnBudget, value: number) =>
    setDraft((current) => ({ ...current, turn_budget: { ...current.turn_budget, [key]: value } }))

  function save(event: React.FormEvent) {
    event.preventDefault()
    if (note.trim() === '') {
      setNoteMissing(true)
      return
    }
    create.mutate({ ...draft, based_on_id: source.id, change_note: note }, { onSuccess: onSaved })
  }

  return (
    <form
      aria-label={title}
      onSubmit={save}
      noValidate
      className="flex flex-col gap-4 rounded-lg border p-4"
    >
      <h2 className="font-heading text-lg font-medium">{title}</h2>
      <Field label="Name">
        {(id) => <Input id={id} value={draft.name} onChange={(e) => set('name', e.target.value)} />}
      </Field>
      <Field label="System prompt">
        {(id) => (
          <Textarea
            id={id}
            rows={8}
            className="font-mono"
            value={draft.system_prompt}
            onChange={(e) => set('system_prompt', e.target.value)}
          />
        )}
      </Field>
      <Field label="Turn message template">
        {(id) => (
          <Textarea
            id={id}
            rows={5}
            className="font-mono"
            value={draft.turn_message_template}
            onChange={(e) => set('turn_message_template', e.target.value)}
          />
        )}
      </Field>
      <p className="-mt-2 text-xs text-muted-foreground">
        Placeholders: {'{fen}'}, {'{side_to_move}'}, {'{move_number}'}, {'{opponent_last_move}'}. A
        Note, if the Agent wrote one, follows the message.
      </p>
      <Field label="Reminder when no tool is called">
        {(id) => (
          <Textarea
            id={id}
            rows={2}
            className="font-mono"
            value={draft.no_tool_call_reminder}
            onChange={(e) => set('no_tool_call_reminder', e.target.value)}
          />
        )}
      </Field>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Field label="Tool-call protocol">
          {(id) => (
            <NativeSelect
              id={id}
              value={draft.tool_call_protocol}
              onChange={(e) =>
                set('tool_call_protocol', e.target.value as HarnessDraft['tool_call_protocol'])
              }
            >
              <NativeSelectOption value="native">native</NativeSelectOption>
              <NativeSelectOption value="text">text</NativeSelectOption>
            </NativeSelect>
          )}
        </Field>
        <Field label="Tool set">
          {(id) => (
            <NativeSelect
              id={id}
              value={draft.tool_set}
              onChange={(e) => set('tool_set', e.target.value)}
            >
              {TOOL_SETS.map((name) => (
                <NativeSelectOption key={name} value={name}>
                  {name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Temperature">
          {(id) => (
            <Input
              id={id}
              type="number"
              min={0}
              max={2}
              step={0.1}
              placeholder="Provider default"
              value={draft.temperature ?? ''}
              onChange={(e) => {
                const value = numberOrNull(e.target.value)
                // Text that is not a number keeps the last valid temperature, never a silent null.
                if (value !== undefined) set('temperature', value)
              }}
            />
          )}
        </Field>
        <Field label="Reasoning effort">
          {(id) => (
            <NativeSelect
              id={id}
              value={draft.reasoning_effort ?? ''}
              onChange={(e) =>
                set(
                  'reasoning_effort',
                  (e.target.value || null) as HarnessDraft['reasoning_effort'],
                )
              }
            >
              <NativeSelectOption value="">Not sent</NativeSelectOption>
              <NativeSelectOption value="low">low</NativeSelectOption>
              <NativeSelectOption value="medium">medium</NativeSelectOption>
              <NativeSelectOption value="high">high</NativeSelectOption>
            </NativeSelect>
          )}
        </Field>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Turn budget (limits per Turn)</legend>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {BUDGET_FIELDS.map(({ key, label }) => (
            <Field key={key} label={label}>
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={1}
                  step={1}
                  className="tabular-nums"
                  value={draft.turn_budget[key]}
                  onChange={(e) => setBudget(key, Number(e.target.value))}
                />
              )}
            </Field>
          ))}
        </div>
      </fieldset>
      <Field label="What changed and why">
        {(id) => (
          <Textarea
            id={id}
            rows={3}
            required
            aria-invalid={noteMissing || undefined}
            aria-describedby={noteHintId}
            value={note}
            onChange={(e) => {
              setNote(e.target.value)
              setNoteMissing(false)
            }}
          />
        )}
      </Field>
      <p
        id={noteHintId}
        className={
          noteMissing ? '-mt-2 text-xs text-destructive' : '-mt-2 text-xs text-muted-foreground'
        }
      >
        {noteMissing
          ? 'Write what changed and why before saving.'
          : 'Required. It records the reasoning behind this version.'}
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
    </form>
  )
}
