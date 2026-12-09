import type { Experiment, ExperimentGame, SpendEstimate } from '@/features/experiments'
import { BLACK, EXPERIMENT_ID, WHITE } from './game.ts'

/** The Harness version both of the recorded Game's Agents play under, with one Turn budget. */
const HARNESS_VERSION = {
  id: '00000000-0000-4000-8000-00000000d001',
  name: 'baseline v1',
  system_prompt: 'You are playing chess.',
  turn_message_template: 'Position (FEN): {fen}',
  no_tool_call_reminder: 'Call the submit_move tool.',
  tool_set: 'bare',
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

const white = { id: WHITE.id, name: WHITE.name }
const black = { id: BLACK.id, name: BLACK.name }

/** `GET /api/experiments/{EXPERIMENT_ID}/games`: one Game finished, one pair queued behind it. */
export const baselineGames: ExperimentGame[] = [
  {
    id: '00000000-0000-4000-8000-00000000e001',
    white_agent: white,
    black_agent: black,
    status: 'finished',
    result: '0-1',
    termination: 'checkmate',
  },
  {
    id: '00000000-0000-4000-8000-00000000e002',
    white_agent: white,
    black_agent: black,
    status: 'queued',
    result: null,
    termination: null,
  },
  {
    id: '00000000-0000-4000-8000-00000000e003',
    white_agent: black,
    black_agent: white,
    status: 'queued',
    result: null,
    termination: null,
  },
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
