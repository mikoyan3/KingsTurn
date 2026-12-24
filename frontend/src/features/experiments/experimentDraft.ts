/**
 * What the forms that queue Games accept: "New experiment" (#30) and "Queue game pairs". Both check
 * with the generated request schemas and read the limits they state from them (ADR-0030).
 */
import {
  zNewExperimentEstimateRequest,
  zNewExperimentRequest,
  zQueueGamePairsRequest,
} from '@/shared/api/contract.ts'
import type { NewExperiment, NewExperimentEstimate, QueuePairs } from './api.ts'

const estimateFields = zNewExperimentEstimateRequest.shape

/** A limit the generated API contract declares for a field that a form states it for. */
function declared(limit: number | null): number {
  if (limit === null) {
    throw new Error('Expected the API contract to declare a limit that a form states, got none.')
  }
  return limit
}

export const MAX_NAME_LENGTH = declared(zNewExperimentRequest.shape.name.maxLength)
export const MAX_CAP_USD = declared(
  estimateFields.spending_cap_usd.unwrap().unwrap().options[0].maxValue,
)
/** The most Game pairs per pairing, in an estimate and in one queueing. */
export const MAX_PAIRS = declared(estimateFields.pairs.maxValue)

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
  const capValue = Number(cap)
  const isCapValid = cap.trim() !== '' && capValue > 0 && capValue <= MAX_CAP_USD
  const pairsValue = Number(pairs)
  const isPairsValid = /^\d+$/.test(pairs.trim()) && pairsValue >= 1 && pairsValue <= MAX_PAIRS
  const plan = {
    agents: picks.map((pick) => ({ model: pick.model, harness_version_id: pick.harnessVersionId })),
    opening_suite: openingSuite.trim(),
    spending_cap_usd: cap.trim(),
  }
  const estimate = zNewExperimentEstimateRequest.safeParse({ ...plan, pairs: pairsValue })
  const experiment = zNewExperimentRequest.safeParse({ ...plan, name: name.trim() })
  return {
    draft: isCapValid && experiment.success ? experiment.data : null,
    estimatePlan:
      isCapValid && picks.length >= PLAYERS_PER_GAME && isPairsValid && estimate.success
        ? estimate.data
        : null,
    isCapValid,
    isPairsValid,
    missing: [
      ...(name.trim() === '' ? ['a name'] : []),
      ...(picks.some((pick) => pick.model === '' || pick.harnessVersionId === '')
        ? ['a model and an AI setup for every agent']
        : []),
      ...(openingSuite.trim() === '' ? ['an opening suite'] : []),
      ...(isCapValid ? [] : [`a spending cap above $0 and at most $${String(MAX_CAP_USD)}`]),
    ],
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
  const parsed = zQueueGamePairsRequest.safeParse(
    mode === 'two'
      ? { pairs: Number(pairs), agent_ids: [first, second] }
      : { pairs: Number(pairs) },
  )
  const hasPairing = mode === 'round-robin' ? agentCount >= PLAYERS_PER_GAME : first !== second
  return pairs.trim() !== '' && parsed.success && hasPairing ? parsed.data : null
}
