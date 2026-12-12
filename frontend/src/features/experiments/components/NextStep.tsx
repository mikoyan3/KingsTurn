import type { ReactElement } from 'react'
import { Link } from 'react-router'
import type { Experiment } from '../api.ts'
import { OpenTileLink } from './OpenTileLink.tsx'
import { buttonVariants } from '@/shared/ui/button.tsx'

/** What to do in an Experiment that has no finished Game yet, so no result to show (#215). */
export function NextStep({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const { agents, games } = experiment
  if (agents.length < 2) {
    return (
      <Step
        text="A Game needs at least two Agents, and this Experiment has one. Create an Experiment with the Agents you want to compare."
        action={
          <Link to="/experiments/new" className={buttonVariants()}>
            New Experiment
          </Link>
        }
      />
    )
  }
  if (games.queued + games.running > 0) {
    return <Step text="Results appear here once the first Game has finished." />
  }
  return (
    <Step
      text={
        games.aborted > 0
          ? 'Every Game was aborted, so there is no result. Queue Game pairs to try again.'
          : 'No Games yet. Queue Game pairs to start: the two Agents of a pair play each other twice, once with each colour.'
      }
      action={
        <OpenTileLink slug="games" className={buttonVariants()}>
          Queue Game pairs
        </OpenTileLink>
      }
    />
  )
}

function Step({ text, action }: Readonly<{ text: string; action?: ReactElement }>): ReactElement {
  return (
    <div className="flex flex-col items-start gap-4">
      <p>{text}</p>
      {action}
    </div>
  )
}
