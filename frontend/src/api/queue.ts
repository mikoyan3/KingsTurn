import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getJson, postJson } from './client.ts'

/** Response of `GET /api/queue` (backend `adapters/http/queue.py`, #26). */
export interface QueueStatus {
  /** The Game being played, or `null` when none is. */
  running: { id: string; white_agent: string; black_agent: string } | null
  /** Games waiting to be played. */
  queued: number
  /** USD of every priced model call so far, across all Games, as a decimal string. */
  spend_usd: string
  /** The worker claims no further Game once the running one is over. */
  stop_requested: boolean
}

const QUEUE_KEY = ['queue'] as const

/** How often the status is re-read while Games are running or waiting (product design §3). */
export const QUEUE_POLL_MS = 3000

export function fetchQueueStatus(signal?: AbortSignal): Promise<QueueStatus> {
  return getJson<QueueStatus>('/api/queue', signal)
}

/**
 * The Game queue's status for the status line. Polled only while a Game is running, or waits in a
 * queue that is not stopped: an idle or stopped queue is re-read when the window regains focus, so
 * the scale-to-zero API can sleep.
 */
export function useQueueStatus() {
  return useQuery({
    queryKey: QUEUE_KEY,
    queryFn: ({ signal }) => fetchQueueStatus(signal),
    refetchInterval: (query) => {
      const status = query.state.data
      const busy =
        status !== undefined &&
        (status.running !== null || (status.queued > 0 && !status.stop_requested))
      return busy ? QUEUE_POLL_MS : false
    },
  })
}

/** "Stop after current Game" (`stop: true`) or "Resume queue" (`stop: false`). */
export function useQueueControl() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (stop: boolean) =>
      postJson<QueueStatus>(stop ? '/api/queue/stop-after-current' : '/api/queue/resume'),
    onSuccess: (status) => queryClient.setQueryData(QUEUE_KEY, status),
  })
}
