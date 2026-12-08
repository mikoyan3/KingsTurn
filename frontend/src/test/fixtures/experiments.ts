import type { Experiment } from '@/features/experiments'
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
export const experiments: Experiment[] = [
  {
    id: EXPERIMENT_ID,
    name: 'Baseline',
    opening_suite: 'standard',
    spending_cap_usd: '10',
    agents: [WHITE, BLACK].map((agent) => ({ ...agent, harness_version: HARNESS_VERSION })),
  },
]
