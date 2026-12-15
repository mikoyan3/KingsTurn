import { ChevronRight } from 'lucide-react'
import { useId, useState, type ReactElement, type ReactNode } from 'react'
import {
  type HarnessDraft,
  type HarnessVersion,
  type TurnBudget,
  useCreateHarnessVersion,
} from '../api.ts'
import { ApiError } from '@/shared/api/client.ts'
import { zNewHarnessVersionRequest } from '@/shared/api/contract.ts'
import { Range } from '@/shared/components/Range.tsx'
import { Term } from '@/shared/components/Term.tsx'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from '@/shared/ui/button.tsx'
import { Input } from '@/shared/ui/input.tsx'
import { Label } from '@/shared/ui/label.tsx'
import { NativeSelect, NativeSelectOption } from '@/shared/ui/native-select.tsx'
import { Switch } from '@/shared/ui/switch.tsx'
import { Textarea } from '@/shared/ui/textarea.tsx'
import { type Change, changesFrom } from '../changes.ts'
import {
  BUDGET_KEYS,
  MAX_LENGTH,
  TEMPERATURE_RANGE,
  budgetText,
  checkNewVersion,
  EXPLANATION_SENTENCE_VERSION,
  numberIn,
} from '../draft.ts'
import { FIELD_LABELS } from '../fieldLabels.ts'
import { ChangesPanel } from './ChangesPanel.tsx'
import { ExplanationSwitch } from './ExplanationSwitch.tsx'
import { HarnessPreviewPanel } from './HarnessPreviewPanel.tsx'
import { SetupSummaryPanel } from './SetupSummaryPanel.tsx'
import { ToolSwitches } from './ToolSwitches.tsx'

const { tool_call_protocol: zProtocol, reasoning_effort: zReasoningEffort } =
  zNewHarnessVersionRequest.shape

/** The temperature the slider stands at while the provider's default is used. */
const MIDDLE_TEMPERATURE = (TEMPERATURE_RANGE.min + TEMPERATURE_RANGE.max) / 2

/** The fields under "Technical details": a problem with one of them opens it. */
const TECHNICAL_FIELDS: readonly string[] = [
  'turn_message_template',
  'no_tool_call_reminder',
  'tool_call_protocol',
  'reasoning_effort',
  'temperature',
  'turn_budget',
]

function isTechnical(path: string): boolean {
  return TECHNICAL_FIELDS.includes(path.split('.')[0] ?? '')
}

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
 * Why "Save AI setup" is off, in words; `null` when it is on. A setup built from zero has no source
 * (`changeCount` is `null`): only its note is needed.
 */
function saveBlockedBy(changeCount: number | null, note: string): string | null {
  const noNote = note.trim() === ''
  if (changeCount === null) return noNote ? 'Write why first.' : null
  if (changeCount === 0 && noNote) return 'Change something and write why first.'
  if (changeCount === 0) return 'Change something first.'
  if (noNote) return 'Write why first.'
  return null
}

/**
 * Final mix's AI setup form in three panes (product design §7, research design §33.10, §33.19,
 * §33.20): the form, the Tools, and a side pane with the required Change note, the preview and the
 * buttons. Made from `source` (which never changes), the side pane is "What you changed" and Save is
 * off until something changed; built from zero (`source` is `null`, the form starts from `start`)
 * it is "This setup", a summary, and the note is "Why this setup?". Saving checks the fields with
 * the API contract's schema and shows what is wrong at each field (opening "Technical details" when
 * the field is there); then it stores a new version. Save says under it why it is off.
 */
export function HarnessVersionForm({
  start,
  source,
  onSaved,
  onCancel,
}: Readonly<{
  start: HarnessDraft
  source: HarnessVersion | null
  onSaved: (saved: HarnessVersion) => void
  onCancel: () => void
}>): ReactElement {
  // The draft holds the last valid number of each Turn budget limit (for the preview); `budget`
  // holds what is typed, so an emptied field stays empty instead of becoming 0.
  const [draft, setDraft] = useState<HarnessDraft>(start)
  const [budget, setBudget] = useState(() => budgetText(start.turn_budget))
  const [note, setNote] = useState('')
  const [technicalOpen, setTechnicalOpen] = useState(false)
  // Problems show from the first save on, and update as the fields change.
  const [saveTried, setSaveTried] = useState(false)
  const create = useCreateHarnessVersion()
  const noteId = useId()
  const noteHintId = useId()
  const saveReasonId = useId()
  const technicalId = useId()
  const checked = checkNewVersion(draft, budget, source?.id ?? null, note)
  const changes = source === null ? null : changesFrom(source, draft, budget)
  const blockedBy = saveBlockedBy(changes?.length ?? null, note)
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
    if (blockedBy !== null) return
    setSaveTried(true)
    if (!checked.ok) {
      if ([...checked.problems.keys()].some(isTechnical)) setTechnicalOpen(true)
      return
    }
    create.mutate(checked.version, {
      onSuccess: onSaved,
      onError: (error) => {
        if (error instanceof ApiError && [...error.fields.keys()].some(isTechnical)) {
          setTechnicalOpen(true)
        }
      },
    })
  }

  return (
    <form
      aria-label={source === null ? 'New AI setup' : `New version from ${source.name}`}
      onSubmit={save}
      noValidate
      className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)_310px]"
    >
      <div className="glass-panel flex min-w-0 flex-col gap-4.5 p-5.5">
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
        <Field label="Prompt" error={problem('system_prompt')}>
          {(id, errorProps) => (
            <Textarea
              id={id}
              {...errorProps}
              rows={8}
              maxLength={MAX_LENGTH.system_prompt}
              value={draft.system_prompt}
              onChange={(e) => set('system_prompt', e.target.value)}
            />
          )}
        </Field>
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
        <Range
          label="Randomness"
          value={draft.temperature ?? MIDDLE_TEMPERATURE}
          valueText={draft.temperature === null ? "Provider's default" : undefined}
          min={TEMPERATURE_RANGE.min}
          max={TEMPERATURE_RANGE.max}
          step={0.1}
          low="Predictable"
          high="Surprising"
          onChange={(value) => set('temperature', value)}
        />
        <div className="flex flex-col gap-4">
          <button
            type="button"
            aria-expanded={technicalOpen}
            aria-controls={technicalId}
            onClick={() => {
              setTechnicalOpen((current) => !current)
            }}
            className="flex w-fit items-center gap-1 rounded-sm py-1 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-outline"
          >
            <ChevronRight
              aria-hidden="true"
              className={cn(
                'size-4 transition-transform motion-reduce:transition-none',
                technicalOpen && 'rotate-90',
              )}
            />
            Technical details
          </button>
          <div id={technicalId} className="flex flex-col gap-4" hidden={!technicalOpen}>
            {technicalOpen && (
              <TechnicalDetails
                draft={draft}
                budget={budget}
                problem={problem}
                set={set}
                setLimit={setLimit}
              />
            )}
          </div>
        </div>
      </div>
      <ToolSwitches
        chosen={draft.tools}
        source={source}
        onChange={(tools) => set('tools', tools)}
      />
      <div className="min-w-0 lg:sticky lg:top-24">
        <SidePane source={source} changes={changes} draft={draft}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={noteId}>
              {source === null ? 'Why this setup?' : 'Why this change?'}
            </Label>
            <Textarea
              id={noteId}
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
            <p
              id={noteHintId}
              className={
                noteProblem !== undefined
                  ? 'text-xs text-destructive'
                  : 'text-xs text-muted-foreground'
              }
            >
              {noteProblem ?? (
                <>
                  Required. It is kept with the setup as its <Term exact="Change note">reason</Term>
                  .
                </>
              )}
            </p>
          </div>
          <HarnessPreviewPanel draft={draft} />
          {create.isError && (
            <p role="alert" className="text-destructive">
              {create.error.message}
            </p>
          )}
          <div className="flex flex-col gap-2">
            <Button
              type="submit"
              className="w-full"
              disabled={blockedBy !== null || create.isPending}
              aria-describedby={blockedBy === null ? undefined : saveReasonId}
            >
              Save AI setup
            </Button>
            {blockedBy !== null && (
              <p id={saveReasonId} className="text-xs text-muted-foreground">
                {blockedBy}
              </p>
            )}
            <Button type="button" variant="outline" className="w-full" onClick={onCancel}>
              Cancel
            </Button>
          </div>
        </SidePane>
      </div>
    </form>
  )
}

/** "What you changed" for a version made from `source`, else "This setup" (§33.20). */
function SidePane({
  source,
  changes,
  draft,
  children,
}: Readonly<{
  source: HarnessVersion | null
  changes: readonly Change[] | null
  draft: HarnessDraft
  children: ReactNode
}>) {
  return source === null || changes === null ? (
    <SetupSummaryPanel draft={draft}>{children}</SetupSummaryPanel>
  ) : (
    <ChangesPanel sourceName={source.name} changes={changes}>
      {children}
    </ChangesPanel>
  )
}

/**
 * The settings a reader rarely changes (§33.10): the Turn message template and the reminder in
 * monospace (they hold placeholders), the Tool-call protocol, reasoning effort, the provider's
 * default randomness and the five Turn budget limits.
 */
function TechnicalDetails({
  draft,
  budget,
  problem,
  set,
  setLimit,
}: Readonly<{
  draft: HarnessDraft
  budget: Readonly<Record<keyof TurnBudget, string>>
  problem: (path: string) => string | undefined
  set: <K extends keyof HarnessDraft>(key: K, value: HarnessDraft[K]) => void
  setLimit: (key: keyof TurnBudget, text: string) => void
}>) {
  const defaultId = useId()
  return (
    <>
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
        Placeholders: {'{fen}'}, {'{side_to_move}'}, {'{move_number}'}, {'{opponent_last_move}'}. A
        note, if the agent wrote one, follows the message.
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
      <div className="grid grid-cols-2 gap-4">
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
      <div className="flex items-center gap-3">
        <Label htmlFor={defaultId}>Provider&apos;s default randomness</Label>
        <Switch
          id={defaultId}
          checked={draft.temperature === null}
          onCheckedChange={(isOn) => {
            set('temperature', isOn ? null : MIDDLE_TEMPERATURE)
          }}
          className="ml-auto shrink-0"
        />
      </div>
      {problem('temperature') !== undefined && (
        <p className="-mt-2 text-xs text-destructive">{problem('temperature')}</p>
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Turn budget (limits per turn)</legend>
        <div className="grid grid-cols-2 gap-4">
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
    </>
  )
}
