import type { ReactElement } from 'react'
import { Link } from 'react-router'
import { useExperiments } from '@/features/experiments'
import { Page } from '@/shared/components/Page.tsx'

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
  return <Page title="Compare" />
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
