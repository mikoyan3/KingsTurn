import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_basic,
  tableFeatures,
  type ColumnDef,
} from '@tanstack/react-table'
import type { Model } from '../api.ts'
import { PriceCell } from './PriceCell.tsx'
import { formatDate } from '@/shared/lib/format.ts'

/** What the lineup table can do: sort, client-side (TanStack Table v9 features are opt-in). */
export const lineupFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { basic: sortFn_basic },
})

type LineupFeatures = typeof lineupFeatures

/** The model-access check result in words, with the date of the run. */
function accessCheckText(check: Model['access_check']): string {
  if (check === null) return 'Not checked'
  const when = `(${formatDate(check.checked_on)})`
  if (!check.reachable) return `Not reachable ${when}`
  return check.native_tool_calls
    ? `Reachable, native tool calls work ${when}`
    : `Reachable, no native tool calls ${when}`
}

const column = createColumnHelper<LineupFeatures, Model>()

/**
 * The lineup's columns, in display order. Only Tier sorts: it is the one numeric column, and the
 * lineup is short enough to read in the API's order otherwise. The first column is the row header.
 */
export const lineupColumns: ColumnDef<LineupFeatures, Model>[] = column.columns([
  column.accessor('deployment', {
    header: 'Deployment',
    enableSorting: false,
  }),
  column.accessor('family', { header: 'Family', enableSorting: false }),
  column.accessor('tier', { header: 'Tier', sortFn: 'basic', sortDescFirst: true }),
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
    cell: (info) => accessCheckText(info.getValue()),
  }),
  column.accessor('price', {
    header: 'Price per 1M tokens (in / out)',
    enableSorting: false,
    cell: (info) => <PriceCell price={info.getValue()} />,
  }),
])
