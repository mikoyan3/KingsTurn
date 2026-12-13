import type { ReactElement } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useExperiments, type Experiment } from '@/features/experiments'
import { Page } from '@/shared/components/Page.tsx'
import { AgentPicker } from './components/AgentPicker.tsx'
import { SetupTable } from './components/SetupTable.tsx'
import { CHOICE_PARAM, MIN_CHOICES, readChoices } from './selection.ts'

/**
 * Compare (#223, research design §26): 2 to 4 Agents from any Experiments, what differs in their
 * setup, then how they played.
 */
export function ComparePage(): ReactElement {
  const experiments = useExperiments()

  if (experiments.isPending) {
    return (
      <Page title="Compare">
        <p role="status" className="text-sm text-muted-foreground">
          Loading the Experiments…
        </p>
      </Page>
    )
  }
  if (experiments.isError) {
    return (
      <Page title="Compare">
        <p role="alert">The Experiments could not be loaded: {experiments.error.message}</p>
      </Page>
    )
  }
  const played = experiments.data.filter(({ games }) => games.finished > 0)
  if (played.length === 0) return <NoResults />
  return <Comparison experiments={played} />
}

function Comparison({ experiments }: Readonly<{ experiments: readonly Experiment[] }>) {
  const [params, setParams] = useSearchParams()
  const keys = params.getAll(CHOICE_PARAM)
  const { choices } = readChoices(keys, experiments)
  const chosen = new Set(choices.map(({ key }) => key))

  const toggle = (key: string) => {
    const next = chosen.has(key)
      ? choices.filter((choice) => choice.key !== key).map((choice) => choice.key)
      : [...choices.map((choice) => choice.key), key]
    setParams(new URLSearchParams(next.map((value) => [CHOICE_PARAM, value])))
  }

  return (
    <Page title="Compare">
      <AgentPicker experiments={experiments} chosen={chosen} onToggle={toggle} />
      {choices.length >= MIN_CHOICES && <SetupTable choices={choices} />}
    </Page>
  )
}

function NoResults(): ReactElement {
  return (
    <Page title="Compare">
      <section aria-labelledby="no-results" className="flex flex-col gap-2">
        <h2 id="no-results" className="text-lg font-semibold">
          No results yet
        </h2>
        <p className="text-muted-foreground">
          Compare needs Agents with finished Games. Create an Experiment, play its Games, then come
          back to compare its Agents with each other or with Agents of other Experiments.
        </p>
        <p>
          <Link to="/experiments/new" className="font-medium underline underline-offset-4">
            New Experiment
          </Link>
        </p>
      </section>
    </Page>
  )
}
