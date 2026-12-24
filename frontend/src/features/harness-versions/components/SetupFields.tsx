import type { ReactElement } from 'react'
import { MAX_LENGTH, MIDDLE_TEMPERATURE, TEMPERATURE_RANGE } from '../draft.ts'
import { FIELD_LABELS, RANDOMNESS_LABEL } from '../fieldLabels.ts'
import type { HarnessVersionFormState } from '../useHarnessVersionForm.ts'
import { ExplanationSwitch } from './ExplanationSwitch.tsx'
import { Field } from './Field.tsx'
import { TechnicalDetails } from './TechnicalDetails.tsx'
import { Range } from '@/shared/components/Range.tsx'
import { Input } from '@/shared/ui/input.tsx'
import { Textarea } from '@/shared/ui/textarea.tsx'

/** The form's first pane: the name, the prompt, the Explanation, Randomness and the rest. */
export function SetupFields({ form }: Readonly<{ form: HarnessVersionFormState }>): ReactElement {
  const { draft, problem, set } = form
  return (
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
        onToggle={form.askForExplanation}
      />
      <Range
        label={RANDOMNESS_LABEL}
        value={draft.temperature ?? MIDDLE_TEMPERATURE}
        valueText={draft.temperature === null ? "Provider's default" : undefined}
        min={TEMPERATURE_RANGE.min}
        max={TEMPERATURE_RANGE.max}
        step={0.1}
        low="Predictable"
        high="Surprising"
        onChange={(value) => set('temperature', value)}
      />
      <TechnicalDetails form={form} />
    </div>
  )
}
