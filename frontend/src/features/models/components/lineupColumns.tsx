import { createColumnHelper } from '@tanstack/react-table'
import type { Model } from '../api.ts'
import { AccessCheckCell } from './AccessCheckCell.tsx'
import { PriceCell } from './PriceCell.tsx'
import type { DataTableColumns, DataTableFeatures } from '@/shared/components/dataTableFeatures.ts'

const column = createColumnHelper<DataTableFeatures, Model>()

/**
 * `native`, with the most Tools the Provider lets the Model be offered under it when that is
 * limited (Llama on Foundry: one). A native Harness version with more Tools aborts every Turn.
 */
function nativeLabel(maxTools: number | null): string {
  if (maxTools === null) return 'native'
  return `native (${maxTools === 1 ? 'one Tool' : `${maxTools} Tools`} at most)`
}

/**
 * The lineup's columns, in display order. Only Tier sorts: it is the one numeric column, and the
 * lineup is short enough to read in the API's order otherwise. Each column's `meta`
 * (`@/shared/components/columnMeta.ts`) says how its cells render: the deployment is the row header.
 */
export const lineupColumns: DataTableColumns<Model> = column.columns([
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
    cell: (info) =>
      info
        .getValue()
        .map((protocol) =>
          protocol === 'native' ? nativeLabel(info.row.original.max_native_tools) : protocol,
        )
        .join(', '),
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
