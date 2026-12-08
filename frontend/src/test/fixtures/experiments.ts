import type { Experiment } from '@/features/experiments'
import { BLACK, WHITE } from './game.ts'

/** The recorded Game's Experiment: both Agents share one Turn budget. */
const TURN_BUDGET = {
  max_model_calls: 6,
  max_output_tokens: 4096,
  max_illegal_move_attempts: 3,
  max_malformed_tool_calls: 2,
  max_note_chars: 500,
}

/** `GET /api/experiments`: the Experiment the recorded Game (`game.ts`) belongs to. */
export const experiments: Experiment[] = [
  {
    id: 'experiment-1',
    name: 'Baseline',
    agents: [WHITE, BLACK].map((agent) => ({
      ...agent,
      harness_version: { id: 'harness-1', name: 'baseline v1', turn_budget: TURN_BUDGET },
    })),
  },
]
