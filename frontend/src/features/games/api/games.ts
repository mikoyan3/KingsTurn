import { useQuery } from '@tanstack/react-query'
import { getJson } from '@/shared/api/client.ts'
import {
  zGameResponse,
  type GameAgentResponse,
  type GameResponse,
  type GameStatus,
  type InfrastructureEventResponse,
  type ModelCallResponse,
  type ToolCallResponse,
  type TurnInProgressResponse,
  type TurnResponse,
} from '@/shared/api/contract.ts'

/**
 * `GET /api/games/{id}` (backend `adapters/http/games.py`), named as the viewer speaks of it. The
 * types are the generated API contract's (ADR-0030). Money arrives as a decimal string and is only
 * converted for display.
 */
export type Game = GameResponse
export type GameAgent = GameAgentResponse
export type Turn = TurnResponse
export type ModelCall = ModelCallResponse
export type ToolCall = ToolCallResponse
export type InfrastructureEvent = InfrastructureEventResponse
/**
 * The Turn being played in a running Game, as far as it has got (#123). `null` before a Turn's
 * first model call and once the Game is over; the finished Turn then appears in `turns`.
 */
export type TurnInProgress = TurnInProgressResponse
export type { GameStatus }

/** How often an unfinished Game is re-fetched (product design §3: every 2–3 s). */
export const GAME_POLL_INTERVAL_MS = 2500

/** Whether a Game can still change: queued or running. */
export function isGameLive(status: GameStatus): boolean {
  return status === 'queued' || status === 'running'
}

export function fetchGame(gameId: string, signal?: AbortSignal): Promise<Game> {
  return getJson(`/api/games/${encodeURIComponent(gameId)}`, zGameResponse, signal)
}

/**
 * One Game with every Turn's trace. Re-fetched every {@link GAME_POLL_INTERVAL_MS} while it is
 * queued or running (and while its first response is still awaited). Polling stops for good once
 * it has finished or been aborted, and when it could not be loaded at all (a wrong id): an endless
 * poll would keep the scale-to-zero API awake. A failed poll of a loaded Game is retried.
 */
export function useGame(gameId: string) {
  return useQuery({
    queryKey: ['games', gameId],
    queryFn: ({ signal }) => fetchGame(gameId, signal),
    refetchInterval: ({ state }) => {
      if (state.data) return isGameLive(state.data.status) ? GAME_POLL_INTERVAL_MS : false
      return state.status === 'error' ? false : GAME_POLL_INTERVAL_MS
    },
  })
}
