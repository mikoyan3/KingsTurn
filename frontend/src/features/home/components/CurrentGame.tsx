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
 * The running Game, else the latest finished one, else how to start, on the background with no
 * panel (Final mix's hero, #256). A Game that has just ended stays on screen as the latest result,
 * so its last Moves are still played one at a time. Whatever it shows holds the page's h1: the
 * headline, or {@link STAND_IN} while there is none.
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
      <ScreenErrorBoundary key={gameId} what="the game" heading={STAND_IN}>
        <Suspense fallback={<Waiting />}>
          <GamePreview gameId={gameId} standIn={STAND_IN} />
        </Suspense>
      </ScreenErrorBoundary>
    )
  } else if (latest.isError) {
    content = (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm">
        {STAND_IN}
        <p>{`The latest game could not be loaded: ${latest.error.message}`}</p>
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
      aria-label="Current game"
      className="flex min-h-80 flex-col justify-center gap-4 pt-[3vh] pb-[5vh] lg:px-[4vw]"
    >
      {content}
      {queue.isError && !queue.data && (
        <p role="status" className="text-sm text-muted-foreground">
          It could not be checked whether a game is running.
        </p>
      )}
    </section>
  )
}

/** The page's h1 while there is no headline to be it: loading, or a part that failed. */
const STAND_IN = <h1 className="sr-only">Home</h1>

function Waiting(): ReactElement {
  return (
    <>
      {STAND_IN}
      <p role="status" className="text-sm text-muted-foreground">
        Loading the game…
      </p>
    </>
  )
}

/** Before the first result: how to start, or why the Games already queued have not started. */
function NoGameYet({ queue }: Readonly<{ queue: QueueStatus | undefined }>): ReactElement {
  if (queue !== undefined && queue.queued > 0) {
    const reason =
      queue.held_reason !== null
        ? `The game queue is held: ${queue.held_reason}`
        : queue.stop_requested
          ? 'The game queue is stopped. Resume it from the top bar.'
          : 'It appears here as soon as it starts.'
    return (
      <>
        <h1 className="text-3xl font-bold tracking-tight">The first game is waiting to start</h1>
        <p className="max-w-prose text-muted-foreground">{reason}</p>
      </>
    )
  }
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">No game has been played yet</h1>
      <p className="max-w-prose text-muted-foreground">
        Create an experiment and choose the agents that play in it, or open one below. Then choose
        “Queue game pairs” there, and the game being played appears here.
      </p>
      <Link to="/experiments/new" className={buttonVariants({ className: 'self-start' })}>
        New experiment
      </Link>
    </>
  )
}
