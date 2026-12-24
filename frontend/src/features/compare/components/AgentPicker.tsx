import { useId, type ReactElement } from 'react'
import type { Experiment } from '@/features/experiments'
import { modelColour } from '@/shared/lib/modelColours.ts'
import { Button } from '@/shared/ui/button.tsx'
import {
  choiceColour,
  choiceKey,
  MAX_CHOICES,
  MIN_CHOICES,
  shortLabel,
  type Choice,
} from '../selection.ts'

/**
 * Final mix's choices (research design §33.21): a button per Agent, with its colour dot and "short
 * name, setup", grouped under each Experiment's name, newest Experiment first. A chosen one is
 * white (the button's `aria-pressed` look).
 */
export function AgentPicker({
  experiments,
  choices,
  onToggle,
}: Readonly<{
  experiments: readonly Experiment[]
  choices: readonly Choice[]
  onToggle: (key: string) => void
}>): ReactElement {
  const labelId = useId()
  // The API lists the Experiments oldest first.
  const newestFirst = [...experiments].reverse()
  return (
    <div role="group" aria-labelledby={labelId} className="-mt-3.5 flex flex-col gap-4">
      <p id={labelId} className="text-muted-foreground">
        {`Choose ${String(MIN_CHOICES)} to ${String(MAX_CHOICES)}, from any experiment.`}
      </p>
      {newestFirst.map((experiment) => (
        <ExperimentChoices
          key={experiment.id}
          experiment={experiment}
          choices={choices}
          onToggle={onToggle}
        />
      ))}
    </div>
  )
}

function ExperimentChoices({
  experiment,
  choices,
  onToggle,
}: Readonly<{
  experiment: Experiment
  choices: readonly Choice[]
  onToggle: (key: string) => void
}>): ReactElement {
  const labelId = useId()
  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <h2 id={labelId} className="text-xs font-medium text-muted-foreground">
        {experiment.name}
      </h2>
      <div className="flex flex-wrap gap-2.5">
        {experiment.agents.map((agent) => {
          const key = choiceKey(experiment.id, agent.id)
          const chosen = choices.find((choice) => choice.key === key)
          return (
            <Button
              key={agent.id}
              type="button"
              variant="outline"
              aria-pressed={chosen !== undefined}
              className="h-auto min-h-9 py-1.5 text-left whitespace-normal"
              onClick={() => {
                onToggle(key)
              }}
            >
              <ColourDot
                colour={chosen ? choiceColour(chosen, choices) : modelColour(agent.model)}
              />
              {shortLabel(agent)}
            </Button>
          )
        })}
      </div>
    </div>
  )
}

/** A choice's colour as Final mix's 10px dot; only for the eye. */
export function ColourDot({ colour }: Readonly<{ colour: string }>): ReactElement {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-2.5 shrink-0 rounded-[3px]"
      style={{ backgroundColor: colour }}
    />
  )
}
