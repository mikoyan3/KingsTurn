import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { getJson } from '@/shared/api/client.ts'
import { zLatestGameResponse, type LatestGameResponse } from '@/shared/api/contract.ts'

/**
 * The most recently finished Game over all Experiments (`GET /api/games/latest`, #214); its `game`
 * is `null` while none has finished. Asked only when `enabled`: a running Game is shown instead.
 *
 * It never polls, because only a Game that ran can change the answer. `afterGameId`, the last Game
 * seen running, is part of the key, so the answer is read afresh once that Game is over.
 */
export function useLatestGame(
  afterGameId: string | null,
  enabled: boolean,
): UseQueryResult<LatestGameResponse> {
  return useQuery({
    queryKey: ['games', 'latest', afterGameId],
    queryFn: ({ signal }) => getJson('/api/games/latest', zLatestGameResponse, signal),
    enabled,
  })
}
