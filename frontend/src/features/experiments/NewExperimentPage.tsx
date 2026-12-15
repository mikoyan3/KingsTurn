import { useState, type ReactElement, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import {
  useCreateExperiment,
  useNewExperimentEstimate,
  type NewExperiment,
  type NewExperimentEstimate,
} from './api.ts'
import { EstimateLine } from './components/EstimateLine.tsx'
import { useHarnessVersions } from '@/features/harness-versions'
import { useModels } from '@/features/models'
import { zNewExperimentEstimateRequest, zNewExperimentRequest } from '@/shared/api/contract.ts'
import { Page } from '@/shared/components/Page.tsx'
import { Term } from '@/shared/components/Term.tsx'
import { Button } from '@/shared/ui/button.tsx'
import { Input } from '@/shared/ui/input.tsx'
import { Label } from '@/shared/ui/label.tsx'
import { NativeSelect, NativeSelectOption } from '@/shared/ui/native-select.tsx'

/** One Agent row of the form: a Model and a Harness version, `''` until picked. */
interface AgentRow {
  key: number
  model: string
  harnessVersionId: string
}

/** The highest Spending cap the API takes (backend `MAX_SPENDING_CAP_USD`). */
const MAX_CAP_USD = 1000

/** The most Game pairs per pairing the estimate takes (backend, `NewExperimentEstimateRequest`). */
const MAX_PAIRS = 50

/**
 * Create an Experiment (product design §2, #30): its name, its Agents picked as Model x Harness
 * version pairs (the API reuses the Agent of a pair that has one), its Opening suite and Spending
 * cap. While the form is valid it shows the pre-start estimate of a round-robin of N Game pairs.
 */
export function NewExperimentPage(): ReactElement {
  const models = useModels()
  const versions = useHarnessVersions()
  const create = useCreateExperiment()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [rows, setRows] = useState<AgentRow[]>([{ key: 0, model: '', harnessVersionId: '' }])
  const [openingSuite, setOpeningSuite] = useState('v1')
  const [cap, setCap] = useState('10')
  const [pairs, setPairs] = useState('1')

  const capValue = Number(cap)
  const capValid = cap.trim() !== '' && capValue > 0 && capValue <= MAX_CAP_USD
  const pairsValue = Number(pairs)
  const pairsValid = /^\d+$/.test(pairs.trim()) && pairsValue >= 1 && pairsValue <= MAX_PAIRS
  const plan = {
    agents: rows.map((row) => ({ model: row.model, harness_version_id: row.harnessVersionId })),
    opening_suite: openingSuite.trim(),
    spending_cap_usd: cap.trim(),
  }
  const parsedEstimate = zNewExperimentEstimateRequest.safeParse({ ...plan, pairs: Number(pairs) })
  const estimatePlan: NewExperimentEstimate | null =
    capValid && rows.length >= 2 && pairsValid && parsedEstimate.success
      ? parsedEstimate.data
      : null
  const estimate = useNewExperimentEstimate(estimatePlan)
  const parsed = zNewExperimentRequest.safeParse({ ...plan, name: name.trim() })
  const draft: NewExperiment | null = capValid && parsed.success ? parsed.data : null
  const missing = [
    ...(name.trim() === '' ? ['a name'] : []),
    ...(rows.some((row) => row.model === '' || row.harnessVersionId === '')
      ? ['a model and an AI setup for every agent']
      : []),
    ...(openingSuite.trim() === '' ? ['an opening suite'] : []),
    ...(capValid ? [] : [`a spending cap above $0 and at most $${MAX_CAP_USD}`]),
  ]

  function updateRow(key: number, change: Partial<AgentRow>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)))
  }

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
            maxLength={200}
            onChange={(e) => {
              setName(e.target.value)
            }}
          />
        </div>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium">
            Agents: each is a model playing with an{' '}
            <Term exact="Harness version" note="Its prompt, its Tools and its limits.">
              AI setup
            </Term>
          </legend>
          {rows.map((row, index) => {
            const n = index + 1
            return (
              <div key={row.key} className="flex flex-wrap items-end gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`agent-${row.key}-model`}>{`Model of agent ${n}`}</Label>
                  <NativeSelect
                    id={`agent-${row.key}-model`}
                    value={row.model}
                    onChange={(e) => {
                      updateRow(row.key, { model: e.target.value })
                    }}
                  >
                    <NativeSelectOption value="">Choose a model</NativeSelectOption>
                    {models.data?.map((model) => (
                      <NativeSelectOption key={model.deployment} value={model.deployment}>
                        {model.display_name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`agent-${row.key}-harness`}>{`AI setup of agent ${n}`}</Label>
                  <NativeSelect
                    id={`agent-${row.key}-harness`}
                    value={row.harnessVersionId}
                    onChange={(e) => {
                      updateRow(row.key, { harnessVersionId: e.target.value })
                    }}
                  >
                    <NativeSelectOption value="">Choose an AI setup</NativeSelectOption>
                    {versions.data?.map((version) => (
                      <NativeSelectOption key={version.id} value={version.id}>
                        {version.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
                {rows.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setRows((current) => current.filter((other) => other.key !== row.key))
                    }}
                  >
                    {`Remove agent ${n}`}
                  </Button>
                )}
              </div>
            )
          })}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setRows((current) => [
                  ...current,
                  {
                    key: Math.max(...current.map((row) => row.key)) + 1,
                    model: '',
                    harnessVersionId: '',
                  },
                ])
              }}
            >
              Add agent
            </Button>
          </div>
          {(models.isError || versions.isError) && (
            <p role="alert" className="text-sm text-destructive">
              The models or AI setups could not be loaded, so no agent can be picked. Check that the
              API is running, then reload the page.
            </p>
          )}
        </fieldset>

        <div className="flex flex-wrap gap-5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-suite">Opening suite</Label>
            <Input
              id="experiment-suite"
              className="w-28"
              value={openingSuite}
              onChange={(e) => {
                setOpeningSuite(e.target.value)
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-cap">Spending cap (USD)</Label>
            <Input
              id="experiment-cap"
              className="w-28 tabular-nums"
              inputMode="decimal"
              value={cap}
              aria-invalid={!capValid}
              aria-describedby="experiment-cap-hint"
              aria-errormessage={capValid ? undefined : 'experiment-cap-error'}
              onChange={(e) => {
                setCap(e.target.value)
              }}
            />
            <span id="experiment-cap-hint" className="text-xs text-muted-foreground">
              {`More than $0, at most $${MAX_CAP_USD}.`}
            </span>
            {!capValid && (
              <span id="experiment-cap-error" className="text-xs font-medium text-destructive">
                {`Enter an amount above $0 and at most $${MAX_CAP_USD}.`}
              </span>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-pairs">Game pairs per pairing (estimate)</Label>
            <Input
              id="experiment-pairs"
              className="w-28 tabular-nums"
              inputMode="numeric"
              value={pairs}
              aria-invalid={!pairsValid}
              aria-errormessage={pairsValid ? undefined : 'experiment-pairs-error'}
              onChange={(e) => {
                setPairs(e.target.value)
              }}
            />
            {/* Pairs only feed the estimate, never the Experiment: a wrong number holds back the
                estimate, not Create, and the words say so. */}
            {!pairsValid && (
              <span id="experiment-pairs-error" className="text-xs font-medium text-destructive">
                {`No estimate until this is a whole number from 1 to ${MAX_PAIRS}.`}
              </span>
            )}
          </div>
        </div>

        <EstimateLine
          estimate={estimate}
          hint={
            estimatePlan === null
              ? 'Pick at least two agents and a valid cap and number of pairs to see the pre-start estimate of a round-robin.'
              : null
          }
        />

        {create.isError && (
          <p role="alert" className="text-sm text-destructive">
            {create.error.message}
          </p>
        )}
        <div className="flex flex-col items-start gap-1.5">
          <Button
            type="submit"
            disabled={draft === null || create.isPending}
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
      </form>
    </Page>
  )
}
