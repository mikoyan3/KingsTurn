import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import type { SpendEstimate } from '../api.ts'
import { countOf } from '../resultsFormat.ts'
import { formatSpend, formatUsd } from '@/shared/lib/format.ts'

/**
 * The pre-start estimate (#27) of the Game pairs a form would queue, against the Experiment's and
 * the global Spending cap. `hint` is shown while the form cannot be estimated yet.
 */
export function EstimateLine({
  estimate,
  hint,
}: Readonly<{ estimate: UseQueryResult<SpendEstimate>; hint: string | null }>): ReactElement {
  return (
    <p role="status" aria-label="Pre-start estimate" className="text-sm tabular-nums">
      {hint ?? estimateText(estimate)}
    </p>
  )
}

function estimateText(estimate: UseQueryResult<SpendEstimate>): string {
  if (estimate.isError) return `No estimate: ${estimate.error.message}`
  if (!estimate.data) return 'Estimating…'
  const {
    games,
    estimate_usd: cost,
    price_table_version: table,
    experiment_cap_usd: cap,
    experiment_spend_usd: spent,
    global_spend_usd: globalSpent,
    global_cap_usd: globalCap,
    within_caps: isWithinCaps,
  } = estimate.data
  // Sentence case on screen (research design §33.3): glossary terms in lower case inside a sentence.
  const count = countOf(games, 'game')
  if (cost === null) {
    return `${count}: no estimate, a model has no price in price table ${table}. Such games are never started.`
  }
  const caps =
    `the experiment’s spending cap (${formatUsd(Number(cap))}, ` +
    `${formatSpend(Number(spent))} spent so far) and the global spending cap ` +
    `(${formatUsd(Number(globalCap))}, ${formatSpend(Number(globalSpent))} spent so far)`
  return isWithinCaps
    ? `${count}: about ${formatUsd(Number(cost))}. Within ${caps}.`
    : `${count}: about ${formatUsd(Number(cost))}. Over ${caps}: the queue would be held before the game that breaks a cap.`
}
