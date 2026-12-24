import type { ReactElement } from 'react'
import { Link } from 'react-router'
import { useQueueControl, useQueueStatus } from './api.ts'
import { Button } from '@/shared/ui/button.tsx'
import { formatSpend } from '@/shared/lib/format.ts'

/**
 * The Game queue at a glance (product design §3, #26): the running Game, how many wait, the spend
 * so far, why the queue is held at a Spending cap (#27), and the "Stop after the current game"
 * control. Opened from the Game queue in the top bar on every screen (`QueueMenu`, #208).
 */
export function QueueStatusLine(): ReactElement | null {
  const status = useQueueStatus()
  const control = useQueueControl()

  if (status.isError) {
    return <p className="text-xs text-muted-foreground">Queue status unavailable</p>
  }
  if (!status.isSuccess) return null
  const {
    running,
    queued,
    spend_usd: spend,
    stop_requested: stopRequested,
    held_reason: heldReason,
  } = status.data

  return (
    <section
      aria-label="Game queue"
      className="flex flex-col items-start gap-2 text-sm text-muted-foreground tabular-nums"
    >
      {running ? (
        <span>
          Running:{' '}
          <Link
            to={`/games/${running.id}`}
            className="text-foreground underline-offset-4 hover:underline"
          >
            {`${running.white_agent} vs ${running.black_agent}`}
          </Link>
        </span>
      ) : (
        <span>No game running</span>
      )}
      <span>{`${queued} queued`}</span>
      <span>{`${formatSpend(Number(spend))} spent`}</span>
      {stopRequested && <span role="status">Stopping after the current game</span>}
      {heldReason !== null && <span role="status">{`Queue held: ${heldReason}`}</span>}
      <Button
        size="sm"
        variant="secondary"
        disabled={control.isPending}
        onClick={() => control.mutate(!stopRequested)}
      >
        {stopRequested ? 'Resume queue' : 'Stop after the current game'}
      </Button>
      {control.isError && (
        <span role="alert" className="text-destructive">
          {`The queue could not be ${control.variables ? 'stopped' : 'resumed'}: ${control.error.message}`}
        </span>
      )}
    </section>
  )
}
