import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getJson, postJson } from '@/shared/api/client.ts'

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
  /**
   * Why the next queued Game does not start: it could break the Experiment's or the global
   * Spending cap (#27). `null` when nothing holds the queue.
   */
  held_reason: string | null
}

const QUEUE_KEY = ['queue'] as const

/** How often the status is re-read while Games are running or waiting (product design §3). */
export const QUEUE_POLL_MS = 3000

export function fetchQueueStatus(signal?: AbortSignal): Promise<QueueStatus> {
  return getJson<QueueStatus>('/api/queue', signal)
}

/**
 * The Game queue's status for the status line. Polled only while a Game is running, or waits in a
 * queue that is neither stopped nor held at a Spending cap: any other queue is re-read when the
 * window regains focus, so the scale-to-zero API can sleep.
 */
export function useQueueStatus() {
  return useQuery({
    queryKey: QUEUE_KEY,
    queryFn: ({ signal }) => fetchQueueStatus(signal),
    refetchInterval: (query) => {
      const status = query.state.data
      // A held queue waits for a cap to change, not for a Game: nothing to re-read (#27).
      const busy =
        status !== undefined &&
        (status.running !== null ||
          (status.queued > 0 && !status.stop_requested && status.held_reason === null))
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
