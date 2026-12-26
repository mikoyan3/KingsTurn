import {
  CircleAlert,
  CirclePause,
  CirclePlay,
  Clock,
  ListOrdered,
  type LucideIcon,
} from 'lucide-react'
import type { ReactElement } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { buttonVariants } from '@/shared/ui/button.tsx'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover.tsx'
import { formatNumber } from '@/shared/lib/format.ts'
import { cn } from '@/shared/lib/utils.ts'
import { useQueueStatus, type QueueStatus } from './api.ts'
import { QueueStatusLine } from './QueueStatusLine.tsx'

/** What the bar shows of the queue: a word or two, its icon, and whether it needs attention. */
interface QueueBadge {
  text: string
  Icon: LucideIcon
  needsAttention: boolean
}

/** The queue in a word or two. A held queue says so before anything else. */
function badge(status: UseQueryResult<QueueStatus>): QueueBadge {
  // A failed poll keeps the answer it had: keep showing it, the next poll may succeed.
  if (!status.data) {
    return status.isError
      ? { text: 'Unavailable', Icon: CircleAlert, needsAttention: true }
      : { text: '…', Icon: ListOrdered, needsAttention: false }
  }
  const { held_reason: heldReason, stop_requested: stopRequested, running, queued } = status.data
  const waiting = `${formatNumber(queued)} queued`
  if (heldReason !== null)
    return { text: `Held · ${waiting}`, Icon: CircleAlert, needsAttention: true }
  if (stopRequested && running)
    return { text: 'Stopping', Icon: CirclePause, needsAttention: false }
  if (stopRequested)
    return { text: `Stopped · ${waiting}`, Icon: CirclePause, needsAttention: false }
  if (running) return { text: `Running · ${waiting}`, Icon: CirclePlay, needsAttention: false }
  if (queued > 0) return { text: waiting, Icon: Clock, needsAttention: false }
  return { text: 'Idle', Icon: ListOrdered, needsAttention: false }
}

/**
 * The Game queue in the top bar, on every page (#208): its state in a word, opening to the full
 * status line with the running Game, the reason a Spending cap holds it, and Stop / Resume. A held
 * queue (or an unreadable status) gets a warning edge and icon, so it is seen without opening it.
 */
export function QueueMenu(): ReactElement {
  const { text, Icon, needsAttention } = badge(useQueueStatus())

  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Game queue: ${text}`}
        className={cn(
          buttonVariants({ variant: 'glass', size: 'sm' }),
          'tabular-nums',
          needsAttention && 'border-destructive/70',
        )}
      >
        <Icon aria-hidden="true" className={cn(needsAttention && 'text-destructive')} />
        <span>{text}</span>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 rounded-2xl border bg-popover/95 p-4 shadow-lg backdrop-blur-xl"
      >
        <QueueStatusLine />
      </PopoverContent>
    </Popover>
  )
}
