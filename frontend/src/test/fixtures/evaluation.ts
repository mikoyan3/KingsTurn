import type {
  EvaluatedMoveResponse,
  EvaluationResponse,
  TotalsResponse as MoveQualityTotals,
} from '@/shared/api/contract.ts'
import { recordedGame } from './game.ts'

// What the API sends, so typed by the contract's response types, not by the viewer's parsed ones.
// Without the deprecated score copies, which the viewer drops (#171 removes them from the API).
type EvaluatedMove = Omit<EvaluatedMoveResponse, 'best_score' | 'second_score' | 'score_after'>
export type EvaluationSet = Omit<EvaluationResponse, 'moves'> & { moves: EvaluatedMove[] }

/**
 * Evaluation sets of the recorded Game (`./game.ts`), shaped like `GET /api/games/{id}/evaluations`.
 * Ply 4 is Black's Forfeit, so only plies 1–3 are judged. Numbers are invented but consistent:
 * Winning chances are from the mover's view, `loss` is before minus after.
 *
 * - Ply 1, `e4`: the Referee's top move → Best (★).
 * - Ply 2, `e5`: the Referee preferred `c7c5` → Mistake (?), loss 0.25.
 * - Ply 3, `Nf3`: the only good move → Great (!!).
 */

function totals(fields: Partial<MoveQualityTotals>): MoveQualityTotals {
  return {
    moves: 0,
    accuracy: null,
    average_centipawn_loss: null,
    class_counts: { blunder: 0, mistake: 0, inaccuracy: 0, good: 0, best: 0, great: 0 },
    ...fields,
  }
}

function move(
  fields: Partial<EvaluatedMove> & Pick<EvaluatedMove, 'ply' | 'color' | 'move_uci'>,
): EvaluatedMove {
  return {
    move_class: 'good',
    best_move_uci: fields.move_uci,
    best_evaluation: { centipawns: 30, mate: null },
    second_move_uci: 'd2d4',
    second_evaluation: { centipawns: 20, mate: null },
    evaluation_after: { centipawns: -30, mate: null },
    winning_chances_before: 0.05,
    winning_chances_after: 0.05,
    loss: 0,
    centipawn_loss: 0,
    accuracy: 100,
    ...fields,
  }
}

export const latestEvaluationSet: EvaluationSet = {
  id: '00000000-0000-4000-8000-00000000e002',
  game_id: recordedGame.id,
  engine: 'Stockfish 15.1',
  settings: { nodes: 1_000_000, hash_mb: 64, threads: 1, multipv: 2 },
  metric_definitions_version: 'v1',
  evaluated_at: '2026-12-03T10:20:00Z',
  totals: {
    white: totals({
      moves: 2,
      accuracy: 100,
      average_centipawn_loss: 0,
      class_counts: { blunder: 0, mistake: 0, inaccuracy: 0, good: 0, best: 1, great: 1 },
    }),
    black: totals({
      moves: 1,
      accuracy: 41.5,
      average_centipawn_loss: 120,
      class_counts: { blunder: 0, mistake: 1, inaccuracy: 0, good: 0, best: 0, great: 0 },
    }),
    game: totals({
      moves: 3,
      accuracy: 80.5,
      average_centipawn_loss: 40,
      class_counts: { blunder: 0, mistake: 1, inaccuracy: 0, good: 0, best: 1, great: 1 },
    }),
  },
  moves: [
    move({ ply: 1, color: 'white', move_uci: 'e2e4', move_class: 'best' }),
    move({
      ply: 2,
      color: 'black',
      move_uci: 'e7e5',
      move_class: 'mistake',
      best_move_uci: 'c7c5',
      winning_chances_before: -0.05,
      winning_chances_after: -0.3,
      loss: 0.25,
      centipawn_loss: 120,
      accuracy: 41.5,
    }),
    move({
      ply: 3,
      color: 'white',
      move_uci: 'g1f3',
      move_class: 'great',
      winning_chances_before: 0.3,
      winning_chances_after: 0.3,
    }),
  ],
}

/** An older set of the same Game, made with fewer nodes; it calls `e5` only an Inaccuracy. */
export const olderEvaluationSet: EvaluationSet = {
  ...latestEvaluationSet,
  id: '00000000-0000-4000-8000-00000000e001',
  settings: { ...latestEvaluationSet.settings, nodes: 20_000, hash_mb: 16 },
  evaluated_at: '2026-12-03T10:18:00Z',
  moves: latestEvaluationSet.moves.map((judged) =>
    judged.ply === 2 ? { ...judged, move_class: 'inaccuracy', loss: 0.12 } : judged,
  ),
}
