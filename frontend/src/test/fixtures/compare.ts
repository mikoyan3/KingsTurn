import type { Experiment, ExperimentResults } from '@/features/experiments'
import { baseline, experiments } from './experiments.ts'
import { BLACK } from './game.ts'
import { baselineResults } from './results.ts'

/**
 * A second Agent of `gpt-test`, under a Harness version that differs from `baseline v1` in its
 * system prompt (one line added), its Tools (a custom choice), its temperature and the Explanation.
 */
export const GPT_TOOLS = {
  id: '00000000-0000-4000-8000-00000000c003',
  name: 'GPT with tools',
  model: 'gpt-test',
  model_display_name: null,
  model_short_name: null,
}

const [baselineAgent] = baseline.agents
if (!baselineAgent) throw new Error('baseline has no Agent')

const TOOLS_HARNESS = {
  ...baselineAgent.harness_version,
  id: '00000000-0000-4000-8000-00000000d003',
  name: 'tools v2',
  system_prompt: 'You are playing chess.\nTest a move before you play it.',
  tool_set: 'custom',
  tools: ['submit_move', 'get_board', 'try_move'],
  temperature: 0.5,
  explanation_sentence_version: 1,
} satisfies Experiment['agents'][number]['harness_version']

/**
 * An Experiment of six finished Games: `GPT_TOOLS` against `BLACK`, which also plays in
 * `baseline`, so `BLACK` there and `GPT_TOOLS` here faced the same opponent as `baseline`'s GPT.
 */
export const toolsTrial: Experiment = {
  id: '00000000-0000-4000-8000-00000000b003',
  name: 'Tools trial',
  opening_suite: 'v1',
  spending_cap_usd: '10.00',
  agents: [
    { ...GPT_TOOLS, harness_version: TOOLS_HARNESS },
    { ...BLACK, harness_version: baselineAgent.harness_version },
  ],
  games: { queued: 0, running: 0, finished: 6, aborted: 0 },
  spend_usd: '0.90',
  status: 'idle',
}

const [blackRow, whiteRow] = baselineResults.leaderboard
if (!blackRow || !whiteRow) throw new Error('baselineResults has two rows')

/**
 * `toolsTrial`'s results: `GPT_TOOLS` won four of six with 80 Accuracy; one of its Models' calls
 * had no price, so its cost per Move is unknown.
 */
export const toolsTrialResults: ExperimentResults = {
  leaderboard: [
    {
      ...whiteRow,
      agent: GPT_TOOLS,
      games: 6,
      wins: 4,
      draws: 0,
      losses: 2,
      score: 4,
      forfeits: 0,
      turns: 120,
      accuracy: 80,
      illegal_move_attempts_per_100_turns: 2.5,
      latency_per_turn_ms: 2400,
      cost_per_move_usd: null,
      move_classes: { blunder: 1, mistake: 2, inaccuracy: 3, good: 6, best: 6, great: 2 },
    },
    {
      ...blackRow,
      games: 6,
      wins: 2,
      draws: 0,
      losses: 4,
      score: 2,
      turns: 118,
      accuracy: 60,
      illegal_move_attempts_per_100_turns: 0,
      latency_per_turn_ms: 1200,
      cost_per_move_usd: '0.0021',
    },
  ],
  head_to_head: [
    { agent_id: GPT_TOOLS.id, opponent_id: BLACK.id, wins: 4, draws: 0, losses: 2 },
    { agent_id: BLACK.id, opponent_id: GPT_TOOLS.id, wins: 2, draws: 0, losses: 4 },
  ],
  games_awaiting_evaluation: 0,
}

/** The default Experiments and `toolsTrial`. */
export const compareExperiments: Experiment[] = [...experiments, toolsTrial]
