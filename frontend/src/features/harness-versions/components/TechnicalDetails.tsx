import { ChevronRight } from 'lucide-react'
import { useId, type ReactElement } from 'react'
import { BUDGET_KEYS, MAX_LENGTH, MIDDLE_TEMPERATURE } from '../draft.ts'
import { FIELD_LABELS } from '../fieldLabels.ts'
import type { HarnessVersionFormState } from '../useHarnessVersionForm.ts'
import { Field } from './Field.tsx'
import { zNewHarnessVersionRequest } from '@/shared/api/contract.ts'
import { cn } from '@/shared/lib/utils.ts'
import { Input } from '@/shared/ui/input.tsx'
import { Label } from '@/shared/ui/label.tsx'
import { NativeSelect, NativeSelectOption } from '@/shared/ui/native-select.tsx'
import { Switch } from '@/shared/ui/switch.tsx'
import { Textarea } from '@/shared/ui/textarea.tsx'

const { tool_call_protocol: zProtocol, reasoning_effort: zReasoningEffort } =
  zNewHarnessVersionRequest.shape

/** The "Technical details" button and, once it is opened, the settings behind it. */
export function TechnicalDetails({
  form,
}: Readonly<{ form: HarnessVersionFormState }>): ReactElement {
  const id = useId()
  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        aria-expanded={form.isTechnicalOpen}
        aria-controls={id}
        onClick={form.toggleTechnical}
        className="flex w-fit items-center gap-1 rounded-sm py-1 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-outline"
      >
        <ChevronRight
          aria-hidden="true"
          className={cn(
            'size-4 transition-transform motion-reduce:transition-none',
            form.isTechnicalOpen && 'rotate-90',
          )}
        />
        Technical details
      </button>
      <div id={id} className="flex flex-col gap-4" hidden={!form.isTechnicalOpen}>
        {form.isTechnicalOpen && <TechnicalFields form={form} />}
      </div>
    </div>
  )
}

/**
 * The settings a reader rarely changes (research design §33.10): the Turn message template and the
 * reminder in monospace (they hold placeholders), the Tool-call protocol, reasoning effort, the
 * provider's default randomness and the five Turn budget limits.
 */
function TechnicalFields({ form }: Readonly<{ form: HarnessVersionFormState }>) {
  const { draft, problem, set } = form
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
      <ModelSettings form={form} />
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
      <TurnBudgetFields form={form} />
    </>
  )
}

/** The Tool-call protocol and the reasoning effort, each one of the API contract's choices. */
function ModelSettings({ form }: Readonly<{ form: HarnessVersionFormState }>) {
  const { draft, set } = form
  return (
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
            {zProtocol.options.map((protocol) => (
              <NativeSelectOption key={protocol} value={protocol}>
                {protocol}
              </NativeSelectOption>
            ))}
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
            {zReasoningEffort.unwrap().options.map((effort) => (
              <NativeSelectOption key={effort} value={effort}>
                {effort}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </Field>
    </div>
  )
}

function TurnBudgetFields({ form }: Readonly<{ form: HarnessVersionFormState }>) {
  const { budget, problem, setLimit } = form
  return (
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
  )
}
