import type { Experiment, ExperimentResults } from '@/features/experiments'
import { nth } from '@/shared/lib/nth.ts'
import { baseline } from './experiments.ts'
import { baselineResults } from './results.ts'

const row = nth(baselineResults.leaderboard, 0)
const { harness_version } = nth(baseline.agents, 0)

/** The Lineup's names of each Model, as the API gives them with every Agent (#252). */
const NAMES = {
  'gpt-4.1-mini': ['GPT-4.1 mini', 'GPT'],
  'Llama-3.3-70B': ['Llama 3.3', 'Llama'],
  'gpt-oss-120b': ['GPT-OSS 120B', 'GPT-OSS'],
} as const

/** Two Agents of one Model under two setups, then one each of two more. The ids are in that order. */
export const MINI_V1 = agent(1, 'gpt-4.1-mini', 'v1')
export const MINI_V2 = agent(2, 'gpt-4.1-mini', 'v2')
export const LLAMA = agent(3, 'Llama-3.3-70B', 'v1')
export const OSS = agent(4, 'gpt-oss-120b', 'v1')

function agent(n: number, model: keyof typeof NAMES, setup: string): Experiment['agents'][number] {
  const [model_display_name, model_short_name] = NAMES[model]
  return {
    id: `00000000-0000-4000-8000-00000000f00${String(n)}`,
    name: `${model} · ${setup}`,
    model,
    model_display_name,
    model_short_name,
    harness_version: { ...harness_version, name: setup },
  }
}

/** An Experiment of four Agents, listed in another order than they are ranked. */
export const ranked: Experiment = { ...baseline, agents: [MINI_V1, MINI_V2, LLAMA, OSS] }

function line(
  { id, name, model, model_display_name, model_short_name }: Experiment['agents'][number],
  [wins, draws, losses]: readonly [number, number, number],
  [rating, lower, upper]: readonly [number, number, number],
): ExperimentResults['leaderboard'][number] {
  const games = wins + draws + losses
  return {
    ...row,
    agent: { id, name, model, model_display_name, model_short_name },
    games,
    wins,
    draws,
    losses,
    score: wins + draws / 2,
    rating: { rating, lower, upper, is_provisional: games < 10 },
  }
}

function met(
  { id: agent_id }: Experiment['agents'][number],
  { id: opponent_id }: Experiment['agents'][number],
  [wins, draws, losses]: readonly [number, number, number],
): ExperimentResults['head_to_head'] {
  return [
    { agent_id, opponent_id, wins, draws, losses },
    { agent_id: opponent_id, opponent_id: agent_id, wins: losses, draws, losses: wins },
  ]
}

/** Llama leads, then gpt-4.1-mini v2, v1 and gpt-oss, which has met only Llama. */
export const rankedResults: ExperimentResults = {
  ...baselineResults,
  leaderboard: [
    line(LLAMA, [7, 2, 1], [1640.4, 1560, 1731.2]),
    line(MINI_V2, [4, 1, 3], [1520.2, 1440, 1601]),
    line(MINI_V1, [2, 1, 5], [1430, 1350, 1512]),
    line(OSS, [0, 0, 4], [1409.4, 1290, 1500]),
  ],
  head_to_head: [
    ...met(LLAMA, MINI_V2, [2, 1, 1]),
    ...met(LLAMA, MINI_V1, [3, 1, 0]),
    ...met(MINI_V2, MINI_V1, [3, 0, 1]),
    ...met(LLAMA, OSS, [4, 0, 0]),
  ],
}
