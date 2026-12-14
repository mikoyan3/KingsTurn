import { createColumnHelper } from '@tanstack/react-table'
import { Link } from 'react-router'
import type { AgentCost, Experiment, GameCost } from '../api.ts'
import { gameStatusLabel } from '../status.ts'
import { AgentMark } from './AgentMark.tsx'
import type { DataTableColumns, DataTableFeatures } from '@/shared/components/dataTableFeatures.ts'
import { formatNumber, formatSpend, formatTurnCost } from '@/shared/lib/format.ts'
import { agentName } from '@/shared/lib/modelNames.ts'
import { ModelName } from '@/shared/components/ModelName.tsx'

/** USD per Move with 4 decimals, as a Turn's cost is; a dash where it is unknown. */
function formatCostPerMove(costPerMoveUsd: string | null): string {
  return costPerMoveUsd === null ? '—' : formatTurnCost(Number(costPerMoveUsd))
}

/** A cost per Move as a number to sort by; unknown is `undefined`, which sorts last either way. */
const costPerMove = (row: AgentCost | GameCost): number | undefined =>
  row.cost_per_move_usd === null ? undefined : Number(row.cost_per_move_usd)

const agent = createColumnHelper<DataTableFeatures, AgentCost>()

/** The opened Cost tile's Agents, in the Experiment's order: spend, Turns, Moves and cost per Move. */
export function agentCostColumns(agents: Experiment['agents']): DataTableColumns<AgentCost> {
  return agent.columns([
    agent.accessor((row) => agentName({ ...row, name: row.agent.name }), {
      id: 'agent',
      header: 'Agent',
      enableSorting: false,
      meta: { isRowHeader: true, cellClassName: 'font-medium' },
      cell: (info) => {
        const { agent: cellAgent, model } = info.row.original
        return (
          <span className="flex items-baseline gap-2">
            <AgentMark agent={{ id: cellAgent.id, model }} agents={agents} />
            <span className="wrap-anywhere">{info.getValue()}</span>
          </span>
        )
      },
    }),
    agent.accessor('model', {
      header: 'Model',
      enableSorting: false,
      cell: (info) => <ModelName model={info.row.original} />,
    }),
    agent.accessor((row) => Number(row.spend_usd), {
      id: 'spend',
      header: 'Spend',
      sortFn: 'basic',
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums' },
      cell: (info) => formatSpend(info.getValue()),
    }),
    agent.accessor('turns', {
      header: 'Turns',
      sortFn: 'basic',
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums' },
      cell: (info) => formatNumber(info.getValue()),
    }),
    agent.accessor('moves', {
      header: 'Moves',
      sortFn: 'basic',
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums' },
      cell: (info) => formatNumber(info.getValue()),
    }),
    agent.accessor(costPerMove, {
      id: 'cost_per_move',
      header: 'Cost per move',
      sortFn: 'basic',
      sortDescFirst: true,
      sortUndefined: 'last',
      meta: { cellClassName: 'tabular-nums' },
      cell: (info) => formatCostPerMove(info.row.original.cost_per_move_usd),
    }),
  ])
}

const game = createColumnHelper<DataTableFeatures, GameCost>()

/**
 * An Agent of a Game's cost row, by display name and setup: the row names only the Agent, so its Model's
 * names come from the Experiment's Agents.
 */
function gameAgentName(ref: GameCost['white_agent'], agents: Experiment['agents']): string {
  const agent = agents.find(({ id }) => id === ref.id)
  return agent === undefined ? ref.name : agentName(agent)
}

/** The opened Cost tile's Games, in play order: each links to the Game viewer, where its Turns' costs are. */
export function gameCostColumns(agents: Experiment['agents']): DataTableColumns<GameCost> {
  return game.columns([
    game.accessor('id', {
      header: 'Game',
      enableSorting: false,
      meta: { isRowHeader: true, cellClassName: 'tabular-nums font-normal' },
      cell: (info) => (
        <Link
          to={`/games/${info.getValue()}`}
          className="underline underline-offset-4 focus-outline"
        >
          {`Game ${info.row.index + 1}`}
        </Link>
      ),
    }),
    game.accessor((row) => gameAgentName(row.white_agent, agents), {
      id: 'white',
      header: 'White',
      enableSorting: false,
    }),
    game.accessor((row) => gameAgentName(row.black_agent, agents), {
      id: 'black',
      header: 'Black',
      enableSorting: false,
    }),
    game.accessor('status', {
      header: 'Status',
      enableSorting: false,
      cell: (info) => gameStatusLabel(info.getValue()),
    }),
    game.accessor((row) => Number(row.spend_usd), {
      id: 'spend',
      header: 'Spend',
      sortFn: 'basic',
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums' },
      cell: (info) => formatSpend(info.getValue()),
    }),
    game.accessor('moves', {
      header: 'Moves',
      sortFn: 'basic',
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums' },
      cell: (info) => formatNumber(info.getValue()),
    }),
    game.accessor(costPerMove, {
      id: 'cost_per_move',
      header: 'Cost per move',
      sortFn: 'basic',
      sortDescFirst: true,
      sortUndefined: 'last',
      meta: { cellClassName: 'tabular-nums' },
      cell: (info) => formatCostPerMove(info.row.original.cost_per_move_usd),
    }),
  ])
}
