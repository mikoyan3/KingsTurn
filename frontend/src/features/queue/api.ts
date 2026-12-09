import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'
import { getJson, postJson } from '@/shared/api/client.ts'
import { zQueueStatusResponse, type QueueStatusResponse } from '@/shared/api/contract.ts'

/**
 * `GET /api/queue` (backend `adapters/http/queue.py`, #26), typed by the generated API contract
 * (ADR-0030): the running Game (`null` when none is), how many wait, the spend so far as a decimal
 * string, whether the worker stops after the running Game, and why a Spending cap holds the queue
 * (`held_reason`, #27; `null` when nothing does).
 */
export type QueueStatus = QueueStatusResponse

/** The queue status's query key: what queues Games (an Experiment's queue form) re-reads it by. */
export const QUEUE_KEY = ['queue'] as const

/** How often the status is re-read while Games are running or waiting (product design §3). */
export const QUEUE_POLL_MS = 3000

function fetchQueueStatus(signal?: AbortSignal): Promise<QueueStatus> {
  return getJson('/api/queue', zQueueStatusResponse, signal)
}

/**
 * The Game queue's status for the status line. Polled only while a Game is running, or waits in a
 * queue that is neither stopped nor held at a Spending cap: any other queue is re-read when the
 * window regains focus, so the scale-to-zero API can sleep.
 */
export function useQueueStatus(): UseQueryResult<QueueStatus> {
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
export function useQueueControl(): UseMutationResult<QueueStatus, Error, boolean> {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (stop: boolean) =>
      postJson(stop ? '/api/queue/stop-after-current' : '/api/queue/resume', zQueueStatusResponse),
    onSuccess: (status) => queryClient.setQueryData(QUEUE_KEY, status),
  })
}
