import type { QueueStatus } from '@/features/queue'

/** `GET /api/queue` with nothing to do: no Game running, none queued, nothing spent. */
export const idleQueue: QueueStatus = {
  running: null,
  queued: 0,
  spend_usd: '0',
  stop_requested: false,
  held_reason: null,
}
