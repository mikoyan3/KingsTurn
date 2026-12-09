import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { z } from 'zod'
import { getJson } from '@/shared/api/client.ts'
import {
  zEvaluatedMoveResponse,
  zEvaluationResponse,
  zPositionEvaluationResponse,
  type MoveClass,
  type TotalsResponse,
} from '@/shared/api/contract.ts'

/**
 * `GET /api/games/{id}/evaluations` (backend `adapters/http/evaluations.py`): every Evaluation set
 * of a Game, oldest first. Winning chances run from −1 to +1, from the mover's view. The response
 * is parsed with the generated API contract's schemas (ADR-0030), each Evaluation reshaped into
 * one of its two kinds.
 */

const { centipawns, mate } = zPositionEvaluationResponse.shape

/**
 * An Evaluation: centipawns, or moves to mate (0: checkmated). The API sends both fields with
 * exactly one set; one with both or neither set breaks the contract.
 */
const zEvaluation = zPositionEvaluationResponse.pipe(
  z.union([
    z
      .object({ centipawns: centipawns.unwrap(), mate: z.null() })
      .transform((value) => ({ kind: 'centipawns' as const, centipawns: value.centipawns })),
    z
      .object({ centipawns: z.null(), mate: mate.unwrap() })
      .transform((value) => ({ kind: 'mate' as const, mate: value.mate })),
  ]),
)

/**
 * One judged Move of an Evaluation set. Picked field by field, so the web app reads only the
 * `evaluation` names: the deprecated copies the API still sends until #171 are dropped by the parse.
 */
const zEvaluatedMove = zEvaluatedMoveResponse
  .pick({
    ply: true,
    color: true,
    move_uci: true,
    move_class: true,
    best_move_uci: true,
    second_move_uci: true,
    winning_chances_before: true,
    winning_chances_after: true,
    loss: true,
    centipawn_loss: true,
    accuracy: true,
  })
  .extend({
    best_evaluation: zEvaluation,
    second_evaluation: zEvaluation.nullable(),
    evaluation_after: zEvaluation,
  })
const zEvaluationSet = zEvaluationResponse.extend({ moves: z.array(zEvaluatedMove).readonly() })
const zEvaluationSets = z.array(zEvaluationSet).readonly()

export type EvaluationSet = z.infer<typeof zEvaluationSet>
export type MoveQualityTotals = TotalsResponse
export type { MoveClass }

function fetchEvaluationSets(
  gameId: string,
  signal?: AbortSignal,
): Promise<readonly EvaluationSet[]> {
  return getJson(`/api/games/${encodeURIComponent(gameId)}/evaluations`, zEvaluationSets, signal)
}

const EVALUATION_POLL_INTERVAL_MS = 10_000
/** 30 polls, 5 minutes: the Referee needs about 2 s per position. */
const EVALUATION_POLLS = 30

/**
 * Every Evaluation set of a Game, fetched once the Game has finished (`enabled`; an aborted Game
 * is never evaluated). The worker evaluates a Game shortly after it finishes, so while there is
 * no set yet the list is re-fetched every {@link EVALUATION_POLL_INTERVAL_MS}, at most
 * {@link EVALUATION_POLLS} times: a Game that is never evaluated (no Referee) must not keep the
 * scale-to-zero API awake.
 */
export function useEvaluationSets(
  gameId: string,
  enabled: boolean,
): UseQueryResult<readonly EvaluationSet[]> {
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
