import type { ReactElement } from 'react'
import { Link } from 'react-router'
import type { Experiment } from '../api.ts'
import { OpenTileLink } from './OpenTileLink.tsx'
import { buttonVariants } from '@/shared/ui/button.tsx'

/**
 * What to do in an Experiment that has no finished Game yet, so no result to show (#215), in
 * sentence case and the title row's words (#257, research design §33.3, §33.9).
 */
export function NextStep({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const { agents, games } = experiment
  if (agents.length < 2) {
    return (
      <Step
        text="A game needs at least two agents, and this experiment has one. Create an experiment with the agents you want to compare."
        action={
          <Link to="/experiments/new" className={buttonVariants()}>
            New experiment
          </Link>
        }
      />
    )
  }
  if (games.queued + games.running > 0) {
    return <Step text="Results appear here once the first game has finished." />
  }
  return (
    <Step
      text={
        games.aborted > 0
          ? 'Every game was aborted, so there is no result. Play more games to try again.'
          : 'No games yet. Play games in pairs: the two agents of a pair play each other twice, once with each colour.'
      }
      action={
        <OpenTileLink slug="games" className={buttonVariants()}>
          Play games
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
