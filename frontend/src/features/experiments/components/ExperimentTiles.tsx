import type { ReactElement } from 'react'
import { Link } from 'react-router'
import { agentFill } from '@/shared/lib/modelColours.ts'
import { agentName, modelShortName } from '@/shared/lib/modelNames.ts'
import { useMotionClass } from '@/shared/lib/useMotionClass.ts'
import { cn } from '@/shared/lib/utils.ts'
import { useExperimentsAfter, useStanding, type Experiment } from '../api.ts'
import { standingOf } from '../standing.ts'
import { progressText } from '../status.ts'

/**
 * The Experiments on Home (#214), newest first, as Final mix's cards (#256): a badge per Agent, the
 * match score at the right, the name, and one line of progress. Read again when the running Game
 * changes, which is when these can change.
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
  const riseIn = useMotionClass('rise-in-children')

  // A failed re-read keeps the list it had.
  if (experiments.isError && !experiments.data) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {`The experiments could not be loaded: ${experiments.error.message}`}
      </p>
    )
  }
  if (!experiments.data) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading the experiments…
      </p>
    )
  }
  if (experiments.data.length === 0) {
    return <p className="text-sm text-muted-foreground">There are no experiments yet.</p>
  }
  return (
    // The cards rise in one after another (#263).
    <ul className={cn('grid gap-5 sm:grid-cols-2 lg:grid-cols-3', riseIn)}>
      {[...experiments.data].reverse().map((experiment) => (
        <ExperimentTile key={experiment.id} experiment={experiment} />
      ))}
    </ul>
  )
}

function ExperimentTile({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const standing = standingOf(experiment, useStanding(experiment))
  const { agents } = experiment
  return (
    <li className="glass-panel panel-hover relative flex min-w-0 flex-col gap-3 p-5.5 focus-outline-within">
      <div className="flex items-center gap-2">
        <ul aria-label="Agents" className="flex flex-wrap gap-2">
          {agents.map((agent) => {
            const fill = agentFill(agent, agents)
            return (
              <li key={agent.id}>
                {/* Final mix's badge: the short name's first letter on the Model's solid fill. */}
                <span
                  aria-hidden="true"
                  className="grid size-9.5 place-items-center rounded-[12px] font-heading text-base font-bold"
                  style={{ backgroundColor: fill.fill, color: fill.text }}
                >
                  {modelShortName(agent).charAt(0).toUpperCase()}
                </span>
                <span className="sr-only">{agentName(agent)}</span>
              </li>
            )
          })}
        </ul>
        {standing.kind === 'score' ? (
          <p className="ml-auto font-scoreboard text-[2rem] whitespace-nowrap tabular-nums">
            {standing.text}
          </p>
        ) : (
          <p className="ml-auto text-right text-sm wrap-anywhere text-muted-foreground">
            {standing.text}
          </p>
        )}
      </div>
      <h3 className="text-lg font-semibold wrap-anywhere">
        {/* Covers the whole card, so it is one large link named by the Experiment. */}
        <Link
          to={`/experiments/${experiment.id}`}
          className="outline-none after:absolute after:inset-0"
        >
          {experiment.name}
        </Link>
      </h3>
      <p className="text-sm text-muted-foreground tabular-nums">{progressText(experiment)}</p>
    </li>
  )
}
