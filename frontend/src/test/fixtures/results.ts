import type { ExperimentResults } from '@/features/experiments'
import { BLACK, WHITE } from './game.ts'

const NO_CLASSES = { blunder: 0, mistake: 0, inaccuracy: 0, good: 0, best: 0, great: 0 }

/**
 * `GET /api/experiments/{EXPERIMENT_ID}/results`: three finished Games. BLACK won two (one by
 * WHITE's Forfeit), so BLACK leads; both Ratings are provisional. WHITE has the better Accuracy.
 */
export const baselineResults: ExperimentResults = {
  leaderboard: [
    {
      agent: { id: BLACK.id, name: BLACK.name },
      games: 3,
      wins: 2,
      draws: 0,
      losses: 1,
      score: 2,
      forfeits: 0,
      rating: { rating: 1550.89, lower: 1500, upper: 1675.8, is_provisional: true },
      accuracy: 61.25,
      average_centipawn_loss: 228,
      blunders_per_100_moves: 20,
      illegal_move_attempts_per_100_turns: 0,
      malformed_tool_calls_per_100_turns: 0,
      tool_calls_per_turn: 1,
      cost_per_move_usd: '0.0000852',
      latency_per_turn_ms: 5,
      move_classes: { ...NO_CLASSES, blunder: 1, inaccuracy: 2, best: 1, great: 1 },
    },
    {
      agent: { id: WHITE.id, name: WHITE.name },
      games: 3,
      wins: 1,
      draws: 0,
      losses: 2,
      score: 1,
      forfeits: 1,
      rating: { rating: 1449.11, lower: 1324.2, upper: 1500, is_provisional: true },
      accuracy: 72.5,
      average_centipawn_loss: 262.5,
      blunders_per_100_moves: 25,
      illegal_move_attempts_per_100_turns: 80,
      malformed_tool_calls_per_100_turns: 0,
      tool_calls_per_turn: 1.6,
      cost_per_move_usd: '0.000144',
      latency_per_turn_ms: 8,
      move_classes: { ...NO_CLASSES, blunder: 1, inaccuracy: 1, best: 1, great: 1 },
    },
  ],
  head_to_head: [
    { agent_id: BLACK.id, opponent_id: WHITE.id, wins: 2, draws: 0, losses: 1 },
    { agent_id: WHITE.id, opponent_id: BLACK.id, wins: 1, draws: 0, losses: 2 },
  ],
  games_awaiting_evaluation: 0,
}
