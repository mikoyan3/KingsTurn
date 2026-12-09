import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { getJson } from '@/shared/api/client.ts'
import {
  zEvaluationSetResponse,
  type EvaluatedMoveResponse,
  type EvaluationSetResponse,
  type MoveClass,
  type PositionEvaluationResponse,
  type TotalsResponse,
} from '@/shared/api/contract.ts'

/**
 * `GET /api/games/{id}/evaluations` (backend `adapters/http/evaluations.py`): every Evaluation set
 * of a Game, oldest first. Winning chances run from −1 to +1, from the mover's view. The schemas
 * are the generated API contract's (ADR-0030).
 */

export type EvaluationSet = EvaluationSetResponse
/** One judged Move of an Evaluation set. */
export type EvaluatedMove = EvaluatedMoveResponse
export type MoveQualityTotals = TotalsResponse
/** An Evaluation: centipawns, or moves to mate (0: checkmated). Exactly one is set. */
export type Evaluation = PositionEvaluationResponse
export type { MoveClass }

const zEvaluationSets = z.array(zEvaluationSetResponse)

export function fetchEvaluationSets(
  gameId: string,
  signal?: AbortSignal,
): Promise<EvaluationSet[]> {
  return getJson(`/api/games/${encodeURIComponent(gameId)}/evaluations`, zEvaluationSets, signal)
}

/**
 * Every Evaluation set of a Game, fetched once the Game has finished (`enabled`; an aborted Game
 * is never evaluated). The worker evaluates a Game shortly after it finishes, so while there is
 * no set yet the list is re-fetched every {@link EVALUATION_POLL_INTERVAL_MS}, at most
 * {@link EVALUATION_POLLS} times: a Game that is never evaluated (no Referee) must not keep the
 * scale-to-zero API awake.
 */
export function useEvaluationSets(gameId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['games', gameId, 'evaluations'],
    queryFn: ({ signal }) => fetchEvaluationSets(gameId, signal),
    enabled,
    refetchInterval: ({ state }) =>
      state.data?.length === 0 && state.dataUpdateCount < EVALUATION_POLLS
        ? EVALUATION_POLL_INTERVAL_MS
        : false,
  })
}

export const EVALUATION_POLL_INTERVAL_MS = 10_000
/** 30 polls, 5 minutes: the Referee needs about 2 s per position. */
export const EVALUATION_POLLS = 30
