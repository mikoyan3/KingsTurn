import { useState, type ReactElement, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import { useCreateExperiment, useNewExperimentEstimate } from './api.ts'
import { AgentPickFields } from './components/AgentPickFields.tsx'
import { EstimateLine } from './components/EstimateLine.tsx'
import { ExperimentSettingsFields } from './components/ExperimentSettingsFields.tsx'
import { checkExperiment, MAX_NAME_LENGTH, type AgentPick } from './experimentDraft.ts'
import { Page } from '@/shared/components/Page.tsx'
import { Button } from '@/shared/ui/button.tsx'
import { Input } from '@/shared/ui/input.tsx'
import { Label } from '@/shared/ui/label.tsx'

/**
 * Create an Experiment (product design §2, #30): its name, its Agents picked as Model x Harness
 * version pairs (the API reuses the Agent of a pair that has one), its Opening suite and Spending
 * cap. While the form is valid it shows the pre-start estimate of a round-robin of N Game pairs.
 */
export function NewExperimentPage(): ReactElement {
  const create = useCreateExperiment()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [picks, setPicks] = useState<readonly AgentPick[]>([
    { key: 0, model: '', harnessVersionId: '' },
  ])
  const [openingSuite, setOpeningSuite] = useState('v1')
  const [cap, setCap] = useState('10')
  const [pairs, setPairs] = useState('1')

  const { draft, estimatePlan, isCapValid, isPairsValid, missing } = checkExperiment({
    name,
    picks,
    openingSuite,
    cap,
    pairs,
  })
  const estimate = useNewExperimentEstimate(estimatePlan)

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draft === null) return
    create.mutate(draft, {
      onSuccess: (experiment) => {
        void navigate(`/experiments/${experiment.id}`)
      },
    })
  }

  return (
    <Page title="New experiment">
      <form
        onSubmit={submit}
        className="glass-panel flex max-w-2xl flex-col gap-4.5 p-5.5"
        noValidate
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="experiment-name">Name</Label>
          <Input
            id="experiment-name"
            value={name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(e) => {
              setName(e.target.value)
            }}
          />
        </div>

        <AgentPickFields picks={picks} setPicks={setPicks} />

        <ExperimentSettingsFields
          openingSuite={openingSuite}
          onOpeningSuiteChange={setOpeningSuite}
          cap={cap}
          isCapValid={isCapValid}
          onCapChange={setCap}
          pairs={pairs}
          isPairsValid={isPairsValid}
          onPairsChange={setPairs}
        />

        <EstimateLine
          estimate={estimate}
          hint={
            estimatePlan === null
              ? 'To see the pre-start estimate of a round-robin, have at least two agents, pick a model and an AI setup for each of them, and give an opening suite, a valid cap and a valid number of pairs.'
              : null
          }
        />

        {create.isError && (
          <p role="alert" className="text-sm text-destructive">
            {create.error.message}
          </p>
        )}
        <CreateButton isDisabled={draft === null || create.isPending} missing={missing} />
      </form>
    </Page>
  )
}

/** The form's submit button, with what is still needed below it. */
function CreateButton({
  isDisabled,
  missing,
}: Readonly<{ isDisabled: boolean; missing: readonly string[] }>): ReactElement {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        type="submit"
        disabled={isDisabled}
        aria-describedby={missing.length > 0 ? 'experiment-missing' : undefined}
      >
        Create experiment
      </Button>
      {missing.length > 0 && (
        <span id="experiment-missing" className="text-xs text-muted-foreground">
          {`Still needed: ${missing.join(', ')}.`}
        </span>
      )}
    </div>
  )
}
