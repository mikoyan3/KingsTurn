import { useMemo, type ReactElement } from 'react'
import { useExperimentCost, type Experiment, type ExperimentCost } from '../api.ts'
import { briefAgentName, costPace } from '../findings.ts'
import { agentCostColumns, gameCostColumns } from './costColumns.tsx'
import { SpendMeter } from '@/shared/components/SpendMeter.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'
import {
  formatNumber,
  formatShare,
  formatSpend,
  formatTurnCost,
  formatUsd,
} from '@/shared/lib/format.ts'
import { agentColour, modelColour } from '@/shared/lib/modelColours.ts'
import { modelName } from '@/shared/lib/modelNames.ts'

/**
 * The opened "Cost" tile (#33, product design §2): the Experiment's spend against its Spending cap, and
 * where it went: per Agent, per Game and per Move. Every Game counts, Aborted ones too, since
 * their Turns were paid for. The amounts are the API's sums of the stored model calls.
 */
export function CostDetails({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const cost = useExperimentCost(experiment.id, experiment.status === 'active')
  // A failed poll keeps the data it had: keep showing it, the next poll may succeed.
  if (cost.data) return <CostBreakdown experiment={experiment} cost={cost.data} />
  if (cost.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {`The cost could not be loaded: ${cost.error.message}`}
      </p>
    )
  }
  return (
    <p role="status" className="text-sm text-muted-foreground">
      Loading the cost…
    </p>
  )
}

/**
 * Final mix's part first (Final mix comparison E11, research design §33.15): what the rest costs at
 * this pace, the 16px meter and a bar per Agent; then the numbers and tables of
 * research design §20.
 */
function CostBreakdown({
  experiment,
  cost,
}: Readonly<{ experiment: Experiment; cost: ExperimentCost }>): ReactElement {
  const { agents } = experiment
  // TanStack Table needs the same columns from one render to the next.
  const agentColumns = useMemo(() => agentCostColumns(agents), [agents])
  const gameColumns = useMemo(() => gameCostColumns(agents), [agents])
  const spend = Number(cost.spend_usd)
  const cap = Number(cost.spending_cap_usd)
  const perMove =
    cost.cost_per_move_usd === null ? '—' : formatTurnCost(Number(cost.cost_per_move_usd))
  const pace = costPace(experiment)
  return (
    <div className="flex flex-col gap-6">
      {pace && <p className="max-w-prose text-muted-foreground">{pace}</p>}
      <div className="flex max-w-190 flex-col gap-2">
        <SpendMeter spend={spend} cap={cap} size="full" />
        <p className="text-muted-foreground tabular-nums">
          {`${formatSpend(spend)} of the ${formatUsd(cap)} spending cap (${formatShare(spend, cap)})`}
        </p>
        <AgentSpendBars agents={agents} cost={cost} />
        <p className="mt-2 text-sm text-muted-foreground tabular-nums">
          {`${formatNumber(cost.moves)} moves in ${formatNumber(cost.turns)} turns · ` +
            `${perMove} per move`}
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
        <h3 className="text-base font-medium">By agent</h3>
        <DataTable label="Cost by agent" columns={agentColumns} data={cost.agents} />
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="text-base font-medium">By game</h3>
        {cost.games.length === 0 ? (
          <p className="text-sm text-muted-foreground">No games yet.</p>
        ) : (
          <DataTable label="Cost by game" columns={gameColumns} data={cost.games} />
        )}
      </section>
    </div>
  )
}

/**
 * Final mix's bar per Model (Final mix comparison E11): each Agent's spend against the largest, in
 * its colour.
 */
function AgentSpendBars({
  agents,
  cost,
}: Readonly<{ agents: Experiment['agents']; cost: ExperimentCost }>): ReactElement {
  const largest = Math.max(...cost.agents.map((row) => Number(row.spend_usd)))
  return (
    <ul
      aria-label="Spend by agent"
      className="mt-6 grid grid-cols-[130px_minmax(0,1fr)_64px] items-center gap-x-3 gap-y-1.25"
    >
      {cost.agents.map((row) => {
        const agent = agents.find(({ id }) => id === row.agent.id)
        const spend = Number(row.spend_usd)
        const width = largest > 0 ? (100 * spend) / largest : 0
        return (
          <li key={row.agent.id} className="col-span-3 grid grid-cols-subgrid items-center">
            <span className="truncate text-sm text-muted-foreground">
              {agent ? briefAgentName(agent, agents) : modelName(row)}
            </span>
            <span
              aria-hidden="true"
              className="h-3 origin-left animate-grow-x rounded-r-[4px] motion-reduce:animate-none"
              style={{
                width: `${String(width)}%`,
                backgroundColor: agent ? agentColour(agent, agents) : modelColour(row.model),
              }}
            />
            <b className="text-right tabular-nums">{formatSpend(spend)}</b>
          </li>
        )
      })}
    </ul>
  )
}
