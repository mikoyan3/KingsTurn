import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { getJson } from '@/shared/api/client.ts'
import {
  zEvaluationResponse,
  type EvaluatedMoveResponse,
  type EvaluationResponse,
  type MoveClass,
  type PositionEvaluationResponse,
  type TotalsResponse,
} from '@/shared/api/contract.ts'

/**
 * `GET /api/games/{id}/evaluations` (backend `adapters/http/evaluations.py`): every Evaluation set
 * of a Game, oldest first. Winning chances run from −1 to +1, from the mover's view. The types are
 * the generated API contract's (ADR-0030).
 */
export type Evaluation = EvaluationResponse
export type EvaluatedMove = EvaluatedMoveResponse
export type MoveQualityTotals = TotalsResponse
/** An Evaluation: centipawns, or moves to mate (0: checkmated). Exactly one is set. */
export type Score = PositionEvaluationResponse
export type { MoveClass }

const zEvaluations = z.array(zEvaluationResponse)

export function fetchEvaluations(gameId: string, signal?: AbortSignal): Promise<Evaluation[]> {
  return getJson(`/api/games/${encodeURIComponent(gameId)}/evaluations`, zEvaluations, signal)
}

/**
 * Every Evaluation set of a Game, fetched once the Game has finished (`enabled`; an aborted Game
 * is never evaluated). The worker scores
 * a Game shortly after it finishes, so while there is none yet the list is re-fetched every
 * {@link EVALUATION_POLL_INTERVAL_MS}, at most {@link EVALUATION_POLLS} times: a Game that is
 * never scored (no Referee) must not keep the scale-to-zero API awake.
 */
export function useEvaluations(gameId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['games', gameId, 'evaluations'],
    queryFn: ({ signal }) => fetchEvaluations(gameId, signal),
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
