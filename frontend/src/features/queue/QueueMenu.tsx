import { CircleAlert, CirclePause, CirclePlay, ListOrdered } from 'lucide-react'
import type { ReactElement } from 'react'
import { buttonVariants } from '@/shared/ui/button.tsx'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover.tsx'
import { cn } from '@/shared/lib/utils.ts'
import { useQueueStatus, type QueueStatus } from './api.ts'
import { QueueStatusLine } from './QueueStatusLine.tsx'

type Tone = 'idle' | 'running' | 'paused' | 'held'

/** The queue in a word or two, for the top bar. A held queue says so before anything else. */
function summary(status: QueueStatus): { text: string; tone: Tone } {
  const queued = `${String(status.queued)} queued`
  if (status.held_reason !== null) return { text: `Held · ${queued}`, tone: 'held' }
  if (status.stop_requested) {
    return status.running
      ? { text: 'Stopping', tone: 'paused' }
      : { text: `Stopped · ${queued}`, tone: 'paused' }
  }
  if (status.running) return { text: `Running · ${queued}`, tone: 'running' }
  if (status.queued > 0) return { text: queued, tone: 'running' }
  return { text: 'Idle', tone: 'idle' }
}

const ICONS = {
  idle: ListOrdered,
  running: CirclePlay,
  paused: CirclePause,
  held: CircleAlert,
} as const

/**
 * The Game queue in the top bar, on every page (#208): its state in a word, opening to the full
 * status line with the running Game, the reason a Spending cap holds it, and Stop / Resume.
 */
export function QueueMenu(): ReactElement {
  const status = useQueueStatus()

  let text = '…'
  let tone: Tone = 'idle'
  if (status.isError) text = 'Unavailable'
  else if (status.isSuccess) ({ text, tone } = summary(status.data))
  const Icon = status.isError ? CircleAlert : ICONS[tone]

  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Game queue: ${text}`}
        className={cn(
          buttonVariants({ variant: tone === 'held' ? 'default' : 'glass', size: 'sm' }),
          'tabular-nums',
        )}
      >
        <Icon aria-hidden="true" />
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
