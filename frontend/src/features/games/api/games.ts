import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { getJson } from '@/shared/api/client.ts'
import { isGameLive, zGame, type Game } from './game.ts'

/** How often an unfinished Game is re-fetched (product design §3: every 2–3 s). */
export const GAME_POLL_INTERVAL_MS = 2500

/** The URL that downloads a Game as an annotated PGN file (#34). */
export function gamePgnUrl(gameId: string): string {
  return `/api/games/${encodeURIComponent(gameId)}/pgn`
}

/** `GET /api/games/{id}` (backend `adapters/http/games.py`), parsed into a {@link Game}. */
function fetchGame(gameId: string, signal?: AbortSignal): Promise<Game> {
  return getJson(`/api/games/${encodeURIComponent(gameId)}`, zGame, signal)
}

/**
 * One Game with every Turn's trace. Re-fetched every {@link GAME_POLL_INTERVAL_MS} while it is
 * queued or running (and while its first response is still awaited). Polling stops for good once
 * it has finished or been aborted, and when it could not be loaded at all (a wrong id): an endless
 * poll would keep the scale-to-zero API awake. A failed poll of a loaded Game is retried.
 */
export function useGame(gameId: string): UseQueryResult<Game> {
  return useQuery({
    queryKey: ['games', gameId],
    queryFn: ({ signal }) => fetchGame(gameId, signal),
    refetchInterval: ({ state }) => {
      if (state.data) return isGameLive(state.data) ? GAME_POLL_INTERVAL_MS : false
      return state.status === 'error' ? false : GAME_POLL_INTERVAL_MS
    },
  })
}
