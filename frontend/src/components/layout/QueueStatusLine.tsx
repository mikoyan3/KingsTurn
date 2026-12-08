import { Link } from 'react-router'
import { useQueueControl, useQueueStatus } from '@/api/queue.ts'
import { Button } from '@/components/ui/button.tsx'
import { formatSpend } from '@/lib/format.ts'

/**
 * The Game queue at a glance (product design §3, #26): the running Game, how many wait, the spend
 * so far, why the queue is held at a Spending cap (#27), and the "Stop after current Game"
 * control. Shown in the app shell on every screen.
 */
export function QueueStatusLine() {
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
    stop_requested: stopping,
    held_reason: heldReason,
  } = status.data

  return (
    <section
      aria-label="Game queue"
      className="flex items-center gap-4 text-xs text-muted-foreground tabular-nums"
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
        <span>No Game running</span>
      )}
      <span>{`${queued} queued`}</span>
      <span>{`${formatSpend(Number(spend))} spent`}</span>
      {stopping && <span role="status">Stopping after current Game</span>}
      {heldReason !== null && <span role="status">{`Queue held: ${heldReason}`}</span>}
      <Button
        size="sm"
        variant="ghost"
        disabled={control.isPending}
        onClick={() => control.mutate(!stopping)}
      >
        {stopping ? 'Resume queue' : 'Stop after current Game'}
      </Button>
    </section>
  )
}
