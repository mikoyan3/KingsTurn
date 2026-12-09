import type { ExperimentResults } from '@/features/experiments'
import { BLACK, WHITE } from './game.ts'

const NO_CLASSES = { blunder: 0, mistake: 0, inaccuracy: 0, good: 0, best: 0, great: 0 }

/**
 * `GET /api/experiments/{EXPERIMENT_ID}/results`: three finished Games. BLACK won two (one by
 * WHITE's Forfeit), so BLACK leads; both Ratings are provisional. WHITE has the better Accuracy.
 * WHITE also looked at the board in two Turns (`get_board`), reached the middlegame and made
 * Illegal move attempts on moves 1 and 14; BLACK made none.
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
      turns: 5,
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
      accuracy_by_phase: { opening: 61.25, middlegame: null, endgame: null },
      tool_calls_per_turn_by_tool: { submit_move: 1 },
      tool_sequences: [{ tools: ['submit_move'], turns: 5 }],
      illegal_move_attempts_by_move_number: [
        { move_number: 1, turns: 3, illegal_move_attempts: 0 },
        { move_number: 2, turns: 2, illegal_move_attempts: 0 },
      ],
    },
    {
      agent: { id: WHITE.id, name: WHITE.name },
      games: 3,
      wins: 1,
      draws: 0,
      losses: 2,
      score: 1,
      forfeits: 1,
      turns: 6,
      rating: { rating: 1449.11, lower: 1324.2, upper: 1500, is_provisional: true },
      accuracy: 72.5,
      average_centipawn_loss: 262.5,
      blunders_per_100_moves: 25,
      illegal_move_attempts_per_100_turns: 83.33,
      malformed_tool_calls_per_100_turns: 0,
      tool_calls_per_turn: 1.6,
      cost_per_move_usd: '0.000144',
      latency_per_turn_ms: 8,
      move_classes: { ...NO_CLASSES, blunder: 1, inaccuracy: 1, best: 1, great: 1 },
      accuracy_by_phase: { opening: 72.5, middlegame: 60, endgame: null },
      tool_calls_per_turn_by_tool: { get_board: 0.4, submit_move: 1.6 },
      tool_sequences: [
        { tools: ['submit_move'], turns: 3 },
        { tools: ['get_board', 'submit_move'], turns: 2 },
        { tools: ['submit_move', 'submit_move', 'submit_move'], turns: 1 },
      ],
      illegal_move_attempts_by_move_number: [
        { move_number: 1, turns: 3, illegal_move_attempts: 4 },
        { move_number: 2, turns: 2, illegal_move_attempts: 0 },
        { move_number: 14, turns: 1, illegal_move_attempts: 1 },
      ],
    },
  ],
  head_to_head: [
    { agent_id: BLACK.id, opponent_id: WHITE.id, wins: 2, draws: 0, losses: 1 },
    { agent_id: WHITE.id, opponent_id: BLACK.id, wins: 1, draws: 0, losses: 2 },
  ],
  games_awaiting_evaluation: 0,
}
