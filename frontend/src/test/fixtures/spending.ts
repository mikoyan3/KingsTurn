import type { ExperimentCostResponse, SpendingResponse } from '@/shared/api/contract.ts'
import { baseline, baselineGames, fresh } from './experiments.ts'
import { BLACK, WHITE } from './game.ts'

/**
 * `GET /api/spending`: $3.50 of the $60 global cap, most in the Baseline Experiment. The Model
 * rows add up to the total, as the API's do (both are sums of the same stored model calls).
 */
export const spending: SpendingResponse = {
  spend_usd: '3.5000000000',
  cap_usd: '60',
  price_table_version: 'v1',
  recorded_price_table_versions: ['v1'],
  experiments: [
    { id: baseline.id, name: baseline.name, spend_usd: '3.4999', spending_cap_usd: '10.00' },
    { id: fresh.id, name: fresh.name, spend_usd: '0.0001', spending_cap_usd: '5.00' },
  ],
  models: [
    {
      model: 'gpt-test',
      spend_usd: '2.25',
      model_calls: 1200,
      unpriced_model_calls: 0,
      model_display_name: null,
      model_short_name: null,
    },
    {
      model: 'claude-test',
      spend_usd: '1.25',
      model_calls: 800,
      unpriced_model_calls: 0,
      model_display_name: null,
      model_short_name: null,
    },
  ],
}

const white = { id: WHITE.id, name: WHITE.name }
const black = { id: BLACK.id, name: BLACK.name }

/**
 * `GET /api/experiments/{baseline.id}/cost`: one Game played (79 Moves, $0.4213), its pair
 * queued behind it and nothing spent on those yet. The Agent and Game rows add up to the total.
 */
export const baselineCost: ExperimentCostResponse = {
  spend_usd: '0.4213000000',
  model_calls: 87,
  unpriced_model_calls: 0,
  turns: 81,
  moves: 79,
  cost_per_move_usd: '0.005332911392405063',
  spending_cap_usd: '10.00',
  agents: [
    {
      agent: white,
      model: WHITE.model,
      model_display_name: null,
      model_short_name: null,
      spend_usd: '0.2120000000',
      model_calls: 45,
      unpriced_model_calls: 0,
      turns: 41,
      moves: 40,
      cost_per_move_usd: '0.0053',
    },
    {
      agent: black,
      model: BLACK.model,
      model_display_name: null,
      model_short_name: null,
      spend_usd: '0.2093000000',
      model_calls: 42,
      unpriced_model_calls: 0,
      turns: 40,
      moves: 39,
      cost_per_move_usd: '0.005366666666666667',
    },
  ],
  games: baselineGames.map((game, i) => ({
    id: game.id,
    white_agent: game.white_agent,
    black_agent: game.black_agent,
    status: game.status,
    spend_usd: i === 0 ? '0.4213000000' : '0',
    model_calls: i === 0 ? 87 : 0,
    unpriced_model_calls: 0,
    turns: i === 0 ? 81 : 0,
    moves: i === 0 ? 79 : 0,
    cost_per_move_usd: i === 0 ? '0.005332911392405063' : null,
  })),
}
