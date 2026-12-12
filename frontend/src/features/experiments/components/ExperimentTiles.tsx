import type { ReactElement } from 'react'
import { Link } from 'react-router'
import { modelColour } from '@/shared/lib/modelColours.ts'
import { useExperimentsAfter, useStanding, type Experiment } from '../api.ts'
import { standingText } from '../standing.ts'
import { progressText, statusLabel } from '../status.ts'

/**
 * The Experiments on Home (#214), newest first: each with its Agents, its score or leader, how many
 * Games are played and its Experiment status. Read again when the running Game changes, which is
 * when these can change.
 */
export function ExperimentTiles({
  running,
  lastRunning,
}: Readonly<{
  /** The running Game's id, `null` when none runs. */
  running: string | null
  /** The last Game seen running, also once it is over. */
  lastRunning: string | null
}>): ReactElement {
  const experiments = useExperimentsAfter(running, lastRunning)

  // A failed re-read keeps the list it had.
  if (experiments.isError && !experiments.data) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {`The Experiments could not be loaded: ${experiments.error.message}`}
      </p>
    )
  }
  if (!experiments.data) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading the Experiments…
      </p>
    )
  }
  if (experiments.data.length === 0) {
    return <p className="text-sm text-muted-foreground">There are no Experiments yet.</p>
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[...experiments.data].reverse().map((experiment) => (
        <ExperimentTile key={experiment.id} experiment={experiment} />
      ))}
    </ul>
  )
}

function ExperimentTile({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const standing = useStanding(experiment)
  const { agents } = experiment
  return (
    <li className="glass-panel relative flex min-w-0 flex-col gap-3 p-5 transition-transform focus-within:ring-3 focus-within:ring-ring/50 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <h3 className="text-lg font-semibold wrap-anywhere">
        {/* Covers the whole tile, so it is one large link named by the Experiment. */}
        <Link
          to={`/experiments/${experiment.id}`}
          className="outline-none after:absolute after:inset-0"
        >
          {experiment.name}
        </Link>
      </h3>
      <ul aria-label="Agents" className="flex flex-col gap-1 text-sm">
        {agents.map((agent) => (
          <li key={agent.id} className="flex items-baseline gap-2 wrap-anywhere">
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-full"
              style={{
                backgroundColor: modelColour(
                  agent.model,
                  agents.some(({ id, model }) => model === agent.model && id < agent.id),
                ),
              }}
            />
            {agent.name}
          </li>
        ))}
      </ul>
      <p className="mt-auto font-scoreboard text-2xl wrap-anywhere tabular-nums">
        {standingText(experiment, standing)}
      </p>
      <p className="flex flex-wrap justify-between gap-x-4 text-sm text-muted-foreground tabular-nums">
        <span>{progressText(experiment.games)}</span>
        <span>{statusLabel(experiment.status)}</span>
      </p>
    </li>
  )
}
