import {
  createSortedRowModel,
  rowSortingFeature,
  sortFn_basic,
  tableFeatures,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table'

/** What every data table can do: sort, client-side (TanStack Table v9 features are opt-in). */
export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { basic: sortFn_basic },
})

export type DataTableFeatures = typeof dataTableFeatures

/** A data table's columns, for rows of `TData`; define them with `createColumnHelper`. */
export type DataTableColumns<TData extends RowData> = ColumnDef<DataTableFeatures, TData>[]
