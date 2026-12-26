import type { Dispatch, ReactElement, SetStateAction } from 'react'
import { Link } from 'react-router'
import type { AgentPick } from '../experimentDraft.ts'
import { useHarnessVersions } from '@/features/harness-versions'
import { useModels } from '@/features/models'
import { LoadError } from '@/shared/components/LoadError.tsx'
import { Term } from '@/shared/components/Term.tsx'
import { Button } from '@/shared/ui/button.tsx'
import { Label } from '@/shared/ui/label.tsx'
import { NativeSelect, NativeSelectOption } from '@/shared/ui/native-select.tsx'

/** The New experiment form's Agents: a row per Agent, each a Model and a Harness version. */
export function AgentPickFields({
  picks,
  setPicks,
}: Readonly<{
  picks: readonly AgentPick[]
  setPicks: Dispatch<SetStateAction<readonly AgentPick[]>>
}>): ReactElement {
  const models = useModels()
  const versions = useHarnessVersions()

  const modelOptions = models.data?.map((model) => ({
    value: model.deployment,
    text: model.display_name,
  }))
  const versionOptions = versions.data?.map((version) => ({
    value: version.id,
    text: version.name,
  }))

  function update(key: number, change: Partial<AgentPick>) {
    setPicks((current) => current.map((pick) => (pick.key === key ? { ...pick, ...change } : pick)))
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium">
        Agents: each is a model playing with an{' '}
        <Term exact="Harness version" note="Its prompt, its tools and its limits.">
          AI setup
        </Term>
      </legend>
      {picks.map((pick, index) => (
        <AgentPickRow
          key={pick.key}
          pick={pick}
          agentNumber={index + 1}
          modelOptions={modelOptions}
          versionOptions={versionOptions}
          onChange={(change) => {
            update(pick.key, change)
          }}
          onRemove={
            picks.length > 1
              ? () => {
                  setPicks((current) => current.filter((other) => other.key !== pick.key))
                }
              : undefined
          }
        />
      ))}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setPicks((current) => [
              ...current,
              {
                key: Math.max(...current.map((pick) => pick.key)) + 1,
                model: '',
                harnessVersionId: '',
              },
            ])
          }}
        >
          Add agent
        </Button>
      </div>
      <PickOptionsState models={models} versions={versions} />
    </fieldset>
  )
}

const EMPTY_LINK_CLASS = 'font-medium text-foreground underline underline-offset-4'

/** Why there is nothing to pick from: still loading, failed to load, or none exists. */
function PickOptionsState({
  models,
  versions,
}: Readonly<{
  models: ReturnType<typeof useModels>
  versions: ReturnType<typeof useHarnessVersions>
}>): ReactElement {
  return (
    <>
      {(models.isPending || versions.isPending) && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the models and AI setups…
        </p>
      )}
      {models.isError && !models.data && (
        <LoadError what="The models" reason={models.error.message} />
      )}
      {versions.isError && !versions.data && (
        <LoadError what="The AI setups" reason={versions.error.message} />
      )}
      {models.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          The model lineup is empty, so no agent can be picked.{' '}
          <Link to="/models" className={EMPTY_LINK_CLASS}>
            How to add a model
          </Link>
        </p>
      )}
      {versions.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          There are no AI setups yet. Make one first:{' '}
          <Link to="/harnesses/new" className={EMPTY_LINK_CLASS}>
            New AI setup
          </Link>
        </p>
      )}
    </>
  )
}

/** One Agent's row: its two choices, and the button that removes it unless it is the only one. */
function AgentPickRow({
  pick,
  agentNumber,
  modelOptions,
  versionOptions,
  onChange,
  onRemove,
}: Readonly<{
  pick: AgentPick
  agentNumber: number
  modelOptions: PickOptions
  versionOptions: PickOptions
  onChange: (change: Partial<AgentPick>) => void
  onRemove: (() => void) | undefined
}>): ReactElement {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <PickSelect
        id={`agent-${pick.key}-model`}
        label={`Model of agent ${agentNumber}`}
        placeholder="Choose a model"
        options={modelOptions}
        value={pick.model}
        onChange={(model) => {
          onChange({ model })
        }}
      />
      <PickSelect
        id={`agent-${pick.key}-harness`}
        label={`AI setup of agent ${agentNumber}`}
        placeholder="Choose an AI setup"
        options={versionOptions}
        value={pick.harnessVersionId}
        onChange={(harnessVersionId) => {
          onChange({ harnessVersionId })
        }}
      />
      {onRemove && (
        <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
          {`Remove agent ${agentNumber}`}
        </Button>
      )}
    </div>
  )
}

/** The choices of a `PickSelect`; absent until they are loaded. */
type PickOptions = readonly Readonly<{ value: string; text: string }>[] | undefined

/** One labelled choice of a row. */
function PickSelect({
  id,
  label,
  placeholder,
  options,
  value,
  onChange,
}: Readonly<{
  id: string
  label: string
  placeholder: string
  options: PickOptions
  value: string
  onChange: (value: string) => void
}>): ReactElement {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect
        id={id}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
        }}
      >
        <NativeSelectOption value="">{placeholder}</NativeSelectOption>
        {options?.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.text}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  )
}
