import { useId, type ReactElement } from 'react'
import type { Experiment } from '@/features/experiments'
import { Button } from '@/shared/ui/button.tsx'
import { agentLabel, choiceKey } from '../selection.ts'

/** One group of toggle buttons per Experiment with a finished Game: each chooses one of its Agents. */
export function AgentPicker({
  experiments,
  chosen,
  onToggle,
}: Readonly<{
  experiments: readonly Experiment[]
  chosen: ReadonlySet<string>
  onToggle: (key: string) => void
}>): ReactElement {
  const labelId = useId()
  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-3">
      <h2 id={labelId} className="text-lg font-semibold">
        Choose Agents
      </h2>
      <p className="text-sm text-muted-foreground">
        Choose 2 to 4, from any Experiment. Each one is an Agent with its results in that
        Experiment.
      </p>
      {experiments.map((experiment) => (
        <ExperimentChoices
          key={experiment.id}
          experiment={experiment}
          chosen={chosen}
          onToggle={onToggle}
        />
      ))}
    </div>
  )
}

function ExperimentChoices({
  experiment,
  chosen,
  onToggle,
}: Readonly<{
  experiment: Experiment
  chosen: ReadonlySet<string>
  onToggle: (key: string) => void
}>): ReactElement {
  const labelId = useId()
  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-wrap items-center gap-2">
      <h3 id={labelId} className="w-full text-sm font-medium text-muted-foreground sm:w-40">
        {experiment.name}
      </h3>
      {experiment.agents.map((agent) => {
        const key = choiceKey(experiment.id, agent.id)
        const pressed = chosen.has(key)
        return (
          <Button
            key={agent.id}
            type="button"
            size="sm"
            variant={pressed ? 'default' : 'outline'}
            aria-pressed={pressed}
            onClick={() => {
              onToggle(key)
            }}
          >
            {agentLabel(agent)}
          </Button>
        )
      })}
    </div>
  )
}
