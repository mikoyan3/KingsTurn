import { createColumnHelper } from '@tanstack/react-table'
import { Link } from 'react-router'
import type { Experiment } from '../api.ts'
import { gameCount, statusLabel } from '../status.ts'
import type { DataTableColumns, DataTableFeatures } from '@/shared/components/dataTableFeatures.ts'
import { formatNumber, formatSpend, formatUsd } from '@/shared/lib/format.ts'

const column = createColumnHelper<DataTableFeatures, Experiment>()

/**
 * The Experiments list's columns (product design §2): name (a link to the Experiment), Agents
 * (each as its Model and AI setup),
 * Game count, spend against the Spending cap, Experiment status. The numeric columns sort.
 */
export const experimentColumns: DataTableColumns<Experiment> = column.columns([
  column.accessor('name', {
    header: 'Name',
    enableSorting: false,
    meta: { isRowHeader: true, cellClassName: 'font-medium' },
    cell: (info) => (
      <Link
        to={`/experiments/${info.row.original.id}`}
        className="underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {info.getValue()}
      </Link>
    ),
  }),
  // On screen an Agent is its Model and its AI setup (product design §11), one per line.
  column.accessor((experiment) => experiment.agents, {
    id: 'agents',
    header: 'Agents',
    enableSorting: false,
    cell: (info) => (
      <ul aria-label={`Agents of ${info.row.original.name}`}>
        {info.getValue().map((agent) => (
          <li key={agent.id}>
            <span className="font-mono">{agent.model}</span>
            {` · ${agent.harness_version.name}`}
          </li>
        ))}
      </ul>
    ),
  }),
  column.accessor((experiment) => gameCount(experiment.games), {
    id: 'games',
    header: 'Games',
    sortFn: 'basic',
    sortDescFirst: true,
    meta: { cellClassName: 'tabular-nums' },
    cell: (info) => formatNumber(info.getValue()),
  }),
  column.accessor((experiment) => Number(experiment.spend_usd), {
    id: 'spend',
    header: 'Spend / cap',
    sortFn: 'basic',
    sortDescFirst: true,
    meta: { cellClassName: 'tabular-nums' },
    cell: (info) =>
      `${formatSpend(info.getValue())} of ${formatUsd(Number(info.row.original.spending_cap_usd))}`,
  }),
  column.accessor('status', {
    header: 'Status',
    enableSorting: false,
    cell: (info) => statusLabel(info.getValue()),
  }),
])
