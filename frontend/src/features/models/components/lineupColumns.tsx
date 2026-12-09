import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_basic,
  tableFeatures,
  type ColumnDef,
} from '@tanstack/react-table'
import type { Model } from '../api.ts'
import { AccessCheckCell } from './AccessCheckCell.tsx'
import './columnMeta.ts'
import { PriceCell } from './PriceCell.tsx'

/** What the lineup table can do: sort, client-side (TanStack Table v9 features are opt-in). */
export const lineupFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { basic: sortFn_basic },
})

type LineupFeatures = typeof lineupFeatures

const column = createColumnHelper<LineupFeatures, Model>()

/**
 * The lineup's columns, in display order. Only Tier sorts: it is the one numeric column, and the
 * lineup is short enough to read in the API's order otherwise. Each column's `meta`
 * (`columnMeta.ts`) says how its cells render: the deployment is the row header.
 */
export const lineupColumns: ColumnDef<LineupFeatures, Model>[] = column.columns([
  column.accessor('deployment', {
    header: 'Deployment',
    enableSorting: false,
    meta: { isRowHeader: true, cellClassName: 'font-mono font-normal' },
  }),
  column.accessor('family', { header: 'Family', enableSorting: false }),
  column.accessor('tier', {
    header: 'Tier',
    sortFn: 'basic',
    sortDescFirst: true,
    meta: { cellClassName: 'tabular-nums' },
  }),
  column.accessor('reasoning', {
    header: 'Reasoning',
    enableSorting: false,
    cell: (info) => (info.getValue() ? 'Yes' : 'No'),
  }),
  column.accessor('protocols', {
    header: 'Tool-call protocols',
    enableSorting: false,
    cell: (info) => info.getValue().join(', '),
  }),
  column.accessor('access_check', {
    header: 'Model-access check',
    enableSorting: false,
    cell: (info) => <AccessCheckCell check={info.getValue()} />,
  }),
  column.accessor('price', {
    header: 'Price per 1M tokens (in / out)',
    enableSorting: false,
    cell: (info) => <PriceCell price={info.getValue()} />,
  }),
])
