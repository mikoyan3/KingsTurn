import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import type { SpendEstimate } from '../api.ts'
import { formatNumber, formatSpend, formatUsd } from '@/shared/lib/format.ts'

/**
 * The pre-start estimate (#27) of the Game pairs a form would queue, against the Experiment's and
 * the global Spending cap. `hint` is shown while the form cannot be estimated yet.
 */
export function EstimateLine({
  estimate,
  hint,
}: Readonly<{ estimate: UseQueryResult<SpendEstimate>; hint: string | null }>): ReactElement {
  return (
    <p
      role="status"
      aria-label="Pre-start estimate"
      className="text-sm text-muted-foreground tabular-nums"
    >
      {hint ?? describe(estimate)}
    </p>
  )
}

function describe(estimate: UseQueryResult<SpendEstimate>): string {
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
    within_caps: within,
  } = estimate.data
  const count = `${formatNumber(games)} ${games === 1 ? 'Game' : 'Games'}`
  if (cost === null) {
    return `${count}: no estimate, a Model has no price in Price table ${table}. Such Games are never started.`
  }
  const caps =
    `the Experiment’s cap (${formatUsd(Number(cap))}) and the global cap ` +
    `(${formatUsd(Number(globalCap))}), with ${formatSpend(Number(spent))} and ` +
    `${formatSpend(Number(globalSpent))} already spent`
  return within
    ? `${count}: about ${formatUsd(Number(cost))}. Within ${caps}.`
    : `${count}: about ${formatUsd(Number(cost))}. Over ${caps}: the queue would be held before the Game that breaks a cap.`
}
