import { useQuery } from '@tanstack/react-query'
import { getJson } from '@/shared/api/client.ts'

/**
 * Response of `GET /api/games/{id}/evaluations` (backend `adapters/http/evaluations.py`): every
 * Evaluation set of a Game, oldest first. Winning chances run from −1 to +1, from the mover's view.
 */
export type MoveClass = 'blunder' | 'mistake' | 'inaccuracy' | 'good' | 'best' | 'great'

/** An Evaluation: centipawns, or moves to mate (0: checkmated). Exactly one is set. */
export interface Score {
  centipawns: number | null
  mate: number | null
}

export interface EvaluatedMove {
  ply: number
  color: 'white' | 'black'
  move_uci: string
  move_class: MoveClass
  best_move_uci: string
  best_score: Score
  second_move_uci: string | null
  second_score: Score | null
  score_after: Score
  winning_chances_before: number
  winning_chances_after: number
  loss: number
  centipawn_loss: number
  accuracy: number
}

export interface MoveQualityTotals {
  moves: number
  accuracy: number | null
  average_centipawn_loss: number | null
  class_counts: Record<MoveClass, number>
}

export interface Evaluation {
  id: string
  game_id: string
  engine: string
  settings: { nodes: number; hash_mb: number; threads: number; multipv: number }
  metric_definitions_version: string
  evaluated_at: string
  totals: { white: MoveQualityTotals; black: MoveQualityTotals; game: MoveQualityTotals }
  moves: EvaluatedMove[]
}

export function fetchEvaluations(gameId: string, signal?: AbortSignal): Promise<Evaluation[]> {
  return getJson<Evaluation[]>(`/api/games/${encodeURIComponent(gameId)}/evaluations`, signal)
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
