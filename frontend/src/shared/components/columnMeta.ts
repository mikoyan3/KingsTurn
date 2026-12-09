import type { CellData, RowData, TableFeatures } from '@tanstack/react-table'

// What a column definition tells the table about its rendering (TanStack Table's `meta`), so a
// column's look stays with its definition instead of being matched by id in the table component.
declare module '@tanstack/table-core' {
  // The type parameters must repeat the library's declaration exactly (names included) for the
  // interfaces to merge, so they stay although this declaration does not use them.
  /* eslint-disable @typescript-eslint/no-unused-vars */
  interface ColumnMeta<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
    TValue extends CellData = CellData,
  > {
    /* eslint-enable @typescript-eslint/no-unused-vars */
    /** Render this column's cells as the row's header (`<th scope="row">`). */
    isRowHeader?: boolean
    /** Classes for this column's body cells. */
    cellClassName?: string
  }
}
