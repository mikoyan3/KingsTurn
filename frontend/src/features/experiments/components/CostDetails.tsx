import { useMemo, type ReactElement } from 'react'
import { useExperimentCost, type Experiment, type ExperimentCost } from '../api.ts'
import { agentCostColumns, gameCostColumns } from './costColumns.tsx'
import { SpendMeter } from './SpendMeter.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'
import {
  formatNumber,
  formatShare,
  formatSpend,
  formatTurnCost,
  formatUsd,
} from '@/shared/lib/format.ts'

/**
 * The opened "Cost" tile (#33, product design §2): the Experiment's spend against its Spending cap, and
 * where it went: per Agent, per Game and per Move. Every Game counts, Aborted ones too, since
 * their Turns were paid for. The amounts are the API's sums of the stored model calls.
 */
export function CostDetails({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const cost = useExperimentCost(experiment.id, experiment.status === 'active')
  if (cost.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {`The cost could not be loaded: ${cost.error.message}`}
      </p>
    )
  }
  if (!cost.data) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading the cost…
      </p>
    )
  }
  return <CostBreakdown experiment={experiment} cost={cost.data} />
}

function CostBreakdown({
  experiment: { agents },
  cost,
}: Readonly<{ experiment: Experiment; cost: ExperimentCost }>): ReactElement {
  const agentColumns = useMemo(() => agentCostColumns(agents), [agents])
  const gameColumns = useMemo(() => gameCostColumns(agents), [agents])
  const spend = Number(cost.spend_usd)
  const cap = Number(cost.spending_cap_usd)
  const perMove =
    cost.cost_per_move_usd === null ? '—' : formatTurnCost(Number(cost.cost_per_move_usd))
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-2">
        <p className="text-lg font-medium tabular-nums">
          {`${formatSpend(spend)} spent of the ${formatUsd(cap)} Spending cap ` +
            `(${formatShare(spend, cap)})`}
        </p>
        <SpendMeter spend={spend} cap={cap} />
        <p className="text-sm text-muted-foreground tabular-nums">
          {`${formatNumber(cost.moves)} Moves in ${formatNumber(cost.turns)} Turns · ` +
            `${perMove} per Move`}
        </p>
        {cost.unpriced_model_calls > 0 && (
          <p className="text-sm text-muted-foreground">
            {cost.unpriced_model_calls === 1
              ? '1 model call had no price: its cost is not counted.'
              : `${formatNumber(cost.unpriced_model_calls)} model calls had no price: ` +
                'their cost is not counted.'}
          </p>
        )}
      </div>
      <section className="flex flex-col gap-2">
        <h3 className="text-base font-medium">By Agent</h3>
        <DataTable label="Cost by Agent" columns={agentColumns} data={cost.agents} />
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="text-base font-medium">By Game</h3>
        {cost.games.length === 0 ? (
          <p className="text-sm text-muted-foreground">No Games yet.</p>
        ) : (
          <DataTable label="Cost by Game" columns={gameColumns} data={cost.games} />
        )}
      </section>
    </div>
  )
}
