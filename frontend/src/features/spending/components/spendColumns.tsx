import { createColumnHelper } from '@tanstack/react-table'
import { Link } from 'react-router'
import type { ExperimentSpend, ModelSpend } from '../api.ts'
import type { DataTableColumns, DataTableFeatures } from '@/shared/components/dataTableFeatures.ts'
import { formatNumber, formatShare, formatSpend, formatUsd } from '@/shared/lib/format.ts'
import { ModelName } from '@/shared/components/ModelName.tsx'

const experiment = createColumnHelper<DataTableFeatures, ExperimentSpend>()

/**
 * The spend of each Experiment against its own Spending cap. The Experiment links to its detail
 * screen, whose Cost tile breaks its spend down further. The numeric columns sort.
 */
export const experimentSpendColumns: DataTableColumns<ExperimentSpend> = experiment.columns([
  experiment.accessor('name', {
    header: 'Experiment',
    enableSorting: false,
    meta: { isRowHeader: true, cellClassName: 'font-medium' },
    cell: (info) => (
      <Link
        to={`/experiments/${info.row.original.id}`}
        className="underline-offset-4 hover:underline focus-outline"
      >
        {info.getValue()}
      </Link>
    ),
  }),
  experiment.accessor((row) => Number(row.spend_usd), {
    id: 'spend',
    header: 'Spend',
    sortFn: 'basic',
    sortDescFirst: true,
    meta: { cellClassName: 'tabular-nums' },
    cell: (info) => formatSpend(info.getValue()),
  }),
  experiment.accessor((row) => Number(row.spending_cap_usd), {
    id: 'cap',
    header: 'Spending cap',
    sortFn: 'basic',
    sortDescFirst: true,
    meta: { cellClassName: 'tabular-nums' },
    cell: (info) => formatUsd(info.getValue()),
  }),
  experiment.accessor((row) => Number(row.spend_usd) / Number(row.spending_cap_usd), {
    id: 'share',
    header: 'Of cap',
    sortFn: 'basic',
    sortDescFirst: true,
    meta: { cellClassName: 'tabular-nums' },
    cell: (info) =>
      formatShare(Number(info.row.original.spend_usd), Number(info.row.original.spending_cap_usd)),
  }),
])

const model = createColumnHelper<DataTableFeatures, ModelSpend>()

/** The spend of each Model across every Experiment, with its share of the global spend. */
export function modelSpendColumns(totalUsd: number): DataTableColumns<ModelSpend> {
  return model.columns([
    model.accessor('model', {
      header: 'Model',
      enableSorting: false,
      meta: { isRowHeader: true, cellClassName: 'font-normal' },
      cell: (info) => <ModelName model={info.row.original} />,
    }),
    model.accessor((row) => Number(row.spend_usd), {
      id: 'spend',
      header: 'Spend',
      sortFn: 'basic',
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums' },
      cell: (info) => formatSpend(info.getValue()),
    }),
    model.accessor('model_calls', {
      header: 'Model calls',
      sortFn: 'basic',
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums' },
      cell: (info) => formatNumber(info.getValue()),
    }),
    model.accessor((row) => Number(row.spend_usd), {
      id: 'share',
      header: 'Share of spend',
      sortFn: 'basic',
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums' },
      cell: (info) => formatShare(info.getValue(), totalUsd),
    }),
  ])
}
