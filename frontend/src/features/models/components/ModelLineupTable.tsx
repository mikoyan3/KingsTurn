import { useTable } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import type { ReactElement } from 'react'
import type { Model } from '../api.ts'
import { cn } from '@/shared/lib/utils.ts'
import { lineupColumns, lineupFeatures } from './lineupColumns.tsx'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table.tsx'

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const

/**
 * The lineup as a TanStack data table (shadcn data-table pattern, columns in `lineupColumns.tsx`),
 * in the API's order until a sortable header is clicked. A column's `meta` says which cell is the
 * row header and how its cells look.
 */
export function ModelLineupTable({ models }: Readonly<{ models: readonly Model[] }>): ReactElement {
  const table = useTable({
    key: 'model-lineup',
    features: lineupFeatures,
    columns: lineupColumns,
    data: models,
  })

  return (
    <Table aria-label="Model lineup">
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id}>
            {group.headers.map((header) => {
              const sorted = header.column.getIsSorted()
              return (
                <TableHead
                  key={header.id}
                  scope="col"
                  className="align-top whitespace-normal text-muted-foreground"
                  aria-sort={sorted ? ARIA_SORT[sorted] : undefined}
                >
                  {header.column.getCanSort() ? (
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className="inline-flex items-center gap-1 rounded-sm font-medium hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <table.FlexRender header={header} />
                      {sorted === 'desc' ? (
                        <ArrowDown aria-hidden className="size-3.5" />
                      ) : sorted === 'asc' ? (
                        <ArrowUp aria-hidden className="size-3.5" />
                      ) : (
                        <ArrowUpDown aria-hidden className="size-3.5" />
                      )}
                    </button>
                  ) : (
                    <table.FlexRender header={header} />
                  )}
                </TableHead>
              )
            })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getAllCells().map((cell) => {
              const meta = cell.column.columnDef.meta
              return meta?.isRowHeader ? (
                <th
                  key={cell.id}
                  scope="row"
                  className={cn('p-2 text-left align-top', meta.cellClassName)}
                >
                  <table.FlexRender cell={cell} />
                </th>
              ) : (
                <TableCell
                  key={cell.id}
                  className={cn('align-top whitespace-normal', meta?.cellClassName)}
                >
                  <table.FlexRender cell={cell} />
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
