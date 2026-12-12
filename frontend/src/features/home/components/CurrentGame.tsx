import { lazy, Suspense, type ReactElement } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { Link } from 'react-router'
import type { QueueStatus } from '@/features/queue'
import { ScreenErrorBoundary } from '@/shared/components/ScreenErrorBoundary.tsx'
import { Button, buttonVariants } from '@/shared/ui/button.tsx'
import { useLatestGame } from '../api.ts'

// The board's libraries come with the games feature: load it only once there is a Game to show, so
// the other pages do not download them (issue #129).
const GamePreview = lazy(() =>
  import('@/features/games').then((module) => ({ default: module.GamePreview })),
)

/**
 * The running Game, else the latest finished one, else how to start. A Game that has just ended
 * stays on screen as the latest result, so its last Moves are still played one at a time.
 */
export function CurrentGame({
  queue,
  running,
  lastRunning,
}: Readonly<{
  queue: UseQueryResult<QueueStatus>
  /** The running Game's id, `null` when none runs. */
  running: string | null
  /** The last Game seen running, also once it is over. */
  lastRunning: string | null
}>): ReactElement {
  const latest = useLatestGame(lastRunning, !queue.isPending && running === null)
  // Until the latest result has been read, the Game that was running is the best answer.
  const gameId = running ?? (latest.data ? (latest.data.game?.id ?? null) : lastRunning)

  let content: ReactElement
  if (gameId !== null) {
    content = (
      // Keyed by the Game, so one that cannot be shown does not keep the next one away.
      <ScreenErrorBoundary key={gameId} what="the Game">
        <Suspense fallback={<Waiting />}>
          <GamePreview gameId={gameId} />
        </Suspense>
      </ScreenErrorBoundary>
    )
  } else if (latest.isError) {
    content = (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm">
        <p>{`The latest Game could not be loaded: ${latest.error.message}`}</p>
        <Button variant="secondary" onClick={() => void latest.refetch()}>
          Try again
        </Button>
      </div>
    )
  } else if (latest.data) {
    content = <NoGameYet queue={queue.data} />
  } else {
    content = <Waiting />
  }

  return (
    <section
      aria-label="Current Game"
      className="glass-panel flex min-h-80 flex-col justify-center gap-4 p-6 lg:p-8"
    >
      {content}
      {queue.isError && !queue.data && (
        <p role="status" className="text-sm text-muted-foreground">
          It could not be checked whether a Game is running.
        </p>
      )}
    </section>
  )
}

function Waiting(): ReactElement {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      Loading the Game…
    </p>
  )
}

/** Before the first result: how to start, or why the Games already queued have not started. */
function NoGameYet({ queue }: Readonly<{ queue: QueueStatus | undefined }>): ReactElement {
  if (queue !== undefined && queue.queued > 0) {
    const reason =
      queue.held_reason !== null
        ? `The Game queue is held: ${queue.held_reason}`
        : queue.stop_requested
          ? 'The Game queue is stopped. Resume it from the top bar.'
          : 'It appears here as soon as it starts.'
    return (
      <>
        <h2 className="text-3xl font-bold tracking-tight">The first Game is waiting to start</h2>
        <p className="max-w-prose text-muted-foreground">{reason}</p>
      </>
    )
  }
  return (
    <>
      <h2 className="text-3xl font-bold tracking-tight">No Game has been played yet</h2>
      <p className="max-w-prose text-muted-foreground">
        Create an Experiment and choose the Agents that play in it, or open one below. Then queue
        Game pairs in its Games tab, and the Game being played appears here.
      </p>
      <Link to="/experiments/new" className={buttonVariants({ className: 'self-start' })}>
        New Experiment
      </Link>
    </>
  )
}
