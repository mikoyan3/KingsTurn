import type { Experiment, ExperimentGame, SpendEstimate } from '@/features/experiments'
import { BLACK, EXPERIMENT_ID, WHITE } from './game.ts'

/** The Harness version both of the recorded Game's Agents play under, with one Turn budget. */
const HARNESS_VERSION = {
  id: '00000000-0000-4000-8000-00000000d001',
  name: 'baseline v1',
  system_prompt: 'You are playing chess.',
  turn_message_template: 'Position (FEN): {fen}',
  no_tool_call_reminder: 'Call the submit_move tool.',
  tool_set: 'observe',
  tools: ['submit_move', 'get_board', 'get_legal_moves'],
  tool_call_protocol: 'native',
  temperature: 1,
  reasoning_effort: null,
  turn_budget: {
    max_model_calls: 6,
    max_output_tokens: 4096,
    max_illegal_move_attempts: 3,
    max_malformed_tool_calls: 2,
    max_note_chars: 500,
  },
  explanation_sentence_version: null,
} satisfies Experiment['agents'][number]['harness_version']

/** `GET /api/experiments`: the Experiment the recorded Game (`game.ts`) belongs to. */
export const baseline: Experiment = {
  id: EXPERIMENT_ID,
  name: 'Baseline',
  opening_suite: 'v1',
  spending_cap_usd: '10.00',
  agents: [WHITE, BLACK].map((agent) => ({ ...agent, harness_version: HARNESS_VERSION })),
  games: { queued: 1, running: 1, finished: 3, aborted: 1 },
  spend_usd: '0.4213',
  status: 'active',
}

/** An Experiment just created: no Games, nothing spent. */
export const fresh: Experiment = {
  id: '00000000-0000-4000-8000-00000000b002',
  name: 'Harness v1 vs v2',
  opening_suite: 'v1',
  spending_cap_usd: '5.00',
  agents: [WHITE].map((agent) => ({ ...agent, harness_version: HARNESS_VERSION })),
  games: { queued: 0, running: 0, finished: 0, aborted: 0 },
  spend_usd: '0',
  status: 'new',
}

export const experiments: Experiment[] = [baseline, fresh]

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** A queued Game of `GET /api/experiments/{id}/games`, `WHITE` against `BLACK`; override the rest. */
export function experimentGame(
  game: Partial<ExperimentGame> & Pick<ExperimentGame, 'id'>,
): ExperimentGame {
  return {
    white_agent: WHITE,
    black_agent: BLACK,
    status: 'queued',
    result: null,
    termination: null,
    fen: START_FEN,
    forfeit_reason: null,
    pair: null,
    white_accuracy: null,
    black_accuracy: null,
    winning_chances: null,
    ...game,
  }
}

/** `GET /api/experiments/{EXPERIMENT_ID}/games`: one Game finished, one pair queued behind it. */
export const baselineGames: ExperimentGame[] = [
  experimentGame({
    id: '00000000-0000-4000-8000-00000000e001',
    status: 'finished',
    result: '0-1',
    termination: 'checkmate',
    fen: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
    white_accuracy: 40.98,
    black_accuracy: 98.49,
    winning_chances: [-0.11, -0.0918, -1, -1],
  }),
  experimentGame({ id: '00000000-0000-4000-8000-00000000e002', pair: 1 }),
  experimentGame({
    id: '00000000-0000-4000-8000-00000000e003',
    white_agent: BLACK,
    black_agent: WHITE,
    pair: 1,
  }),
]

/** A pre-start estimate within both Spending caps. */
export const estimate: SpendEstimate = {
  games: 2,
  estimate_usd: '1.234567',
  price_table_version: 'v1',
  experiment_spend_usd: '0',
  experiment_cap_usd: '5.00',
  global_spend_usd: '3.5',
  global_cap_usd: '60',
  within_caps: true,
}
