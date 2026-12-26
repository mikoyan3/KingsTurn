/**
 * What the forms that queue Games accept: "New experiment" (#30) and "Queue game pairs". Both check
 * with the generated request schemas and read the limits they state from them (ADR-0030).
 */
import {
  zNewExperimentEstimateRequest,
  zNewExperimentRequest,
  zQueueGamePairsRequest,
} from '@/shared/api/contract.ts'
import { typedDecimal, typedWholeNumber } from '@/shared/lib/typedNumber.ts'
import type { NewExperiment, NewExperimentEstimate, QueuePairs } from './api.ts'

const estimateFields = zNewExperimentEstimateRequest.shape

/** The highest value the generated API contract declares for `field`, which a form states. */
function declaredLimit(field: string, limit: number | null): number {
  if (limit === null) {
    throw new Error(
      `Expected the API contract to limit ${field}, got none: the form's words need another source.`,
    )
  }
  return limit
}

export const MAX_NAME_LENGTH = declaredLimit('name', zNewExperimentRequest.shape.name.maxLength)
export const MAX_SUITE_LENGTH = declaredLimit(
  'opening_suite',
  zNewExperimentRequest.shape.opening_suite.unwrap().unwrap().maxLength,
)
export const MAX_CAP_USD = declaredLimit(
  'spending_cap_usd',
  // An optional number or decimal string: its first choice is the number.
  estimateFields.spending_cap_usd.unwrap().unwrap().options[0].maxValue,
)
/** The most Game pairs per pairing of an estimate for a new Experiment. */
export const MAX_ESTIMATED_PAIRS = declaredLimit('pairs', estimateFields.pairs.maxValue)
/** The most Game pairs per pairing of one queueing. */
export const MAX_QUEUED_PAIRS = declaredLimit('pairs', zQueueGamePairsRequest.shape.pairs.maxValue)

const PLAYERS_PER_GAME = 2

/** One Agent row of the form: a Model and a Harness version, `''` until picked. */
export interface AgentPick {
  readonly key: number
  readonly model: string
  readonly harnessVersionId: string
}

/** The New experiment form's fields as typed. */
export interface ExperimentFields {
  readonly name: string
  readonly picks: readonly AgentPick[]
  readonly openingSuite: string
  readonly cap: string
  readonly pairs: string
}

export interface CheckedExperiment {
  /** The Experiment to create; `null` while the form is not one the API takes. */
  readonly draft: NewExperiment | null
  /** What to estimate; `null` while the form cannot be estimated. */
  readonly estimatePlan: NewExperimentEstimate | null
  readonly isCapValid: boolean
  readonly isPairsValid: boolean
  /** What is still needed to create it, in words. */
  readonly missing: readonly string[]
}

export function checkExperiment({
  name,
  picks,
  openingSuite,
  cap,
  pairs,
}: ExperimentFields): CheckedExperiment {
  const capValue = typedDecimal(cap)
  const isCapValid = capValue !== undefined && capValue > 0 && capValue <= MAX_CAP_USD
  const pairsValue = typedWholeNumber(pairs)
  const isPairsValid =
    pairsValue !== undefined && pairsValue >= 1 && pairsValue <= MAX_ESTIMATED_PAIRS
  const plan = {
    agents: picks.map((pick) => ({ model: pick.model, harness_version_id: pick.harnessVersionId })),
    opening_suite: openingSuite.trim(),
    spending_cap_usd: cap.trim(),
  }
  const estimate = zNewExperimentEstimateRequest.safeParse({ ...plan, pairs: pairsValue })
  const experiment = zNewExperimentRequest.safeParse({ ...plan, name: name.trim() })
  // The schemas take an empty Model and Opening suite, which the API refuses: both are checked here.
  const tooManyAgents = (experiment.error?.issues ?? []).flatMap((issue) =>
    issue.code === 'too_big' && issue.path[0] === 'agents'
      ? [`${String(issue.maximum)} agents or fewer`]
      : [],
  )
  const hasEveryAgentPicked = picks.every(
    (pick) => pick.model !== '' && pick.harnessVersionId !== '',
  )
  const hasOpeningSuite = openingSuite.trim() !== ''
  const missing = [
    ...(name.trim() === '' ? ['a name'] : []),
    ...(hasEveryAgentPicked ? [] : ['a model and an AI setup for every agent']),
    ...tooManyAgents,
    ...(hasOpeningSuite ? [] : ['an opening suite']),
    ...(isCapValid ? [] : [`a spending cap above $0 and at most $${String(MAX_CAP_USD)}`]),
  ]
  const canEstimate =
    hasEveryAgentPicked &&
    picks.length >= PLAYERS_PER_GAME &&
    hasOpeningSuite &&
    isCapValid &&
    isPairsValid
  return {
    draft: missing.length === 0 && experiment.success ? experiment.data : null,
    estimatePlan: canEstimate && estimate.success ? estimate.data : null,
    isCapValid,
    isPairsValid,
    missing,
  }
}

/** Which Game pairs to queue: among every Agent of the Experiment, or between two of them. */
export type PairingsMode = 'round-robin' | 'two'

/** The pairs to queue, or `null` while the "Queue game pairs" fields do not make a request. */
export function queuePairsPlan(
  {
    pairs,
    mode,
    first,
    second,
  }: Readonly<{ pairs: string; mode: PairingsMode; first: string; second: string }>,
  agentCount: number,
): QueuePairs | null {
  const count = typedWholeNumber(pairs)
  const parsed = zQueueGamePairsRequest.safeParse(
    mode === 'two' ? { pairs: count, agent_ids: [first, second] } : { pairs: count },
  )
  const hasPairing = mode === 'round-robin' ? agentCount >= PLAYERS_PER_GAME : first !== second
  return parsed.success && hasPairing ? parsed.data : null
}
