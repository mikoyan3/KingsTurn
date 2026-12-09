import { useId, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { chartSvg, downloadPng, downloadSvg, fileName, type LegendItem } from '../chartExport.ts'
import { Button } from '@/shared/ui/button.tsx'
import type { ChartConfig } from '@/shared/ui/chart.tsx'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table.tsx'

/** A chart's numbers as a table: one row per Agent (or series), one column per category. */
export interface ChartTable {
  /** What the row headers name, e.g. `Agent`. */
  rowLabel: string
  columns: readonly string[]
  rows: readonly { header: string; cells: readonly string[] }[]
}

/**
 * A Results chart with what every chart carries (kingsturn-ui: charts; dataviz skill): its title,
 * a legend when it has more than one series, its numbers as a table under "Show the data", and
 * SVG and PNG downloads in the light theme (#32).
 */
export function ChartFigure({
  title,
  note,
  config,
  legend,
  table,
  children,
}: Readonly<{
  title: string
  /** A line under the title: units, scale, what is left out. */
  note?: string
  config: ChartConfig
  legend: readonly LegendItem[]
  table: ChartTable
  children: ReactNode
}>): ReactElement {
  const titleId = useId()
  const chart = useRef<HTMLDivElement>(null)
  const [exportError, setExportError] = useState<string>()

  function exported(): string | undefined {
    const svg = chart.current?.querySelector<SVGSVGElement>('svg.recharts-surface')
    if (!svg) {
      setExportError('The chart is not drawn yet.')
      return undefined
    }
    setExportError(undefined)
    return chartSvg(svg, { title, config, legend })
  }

  return (
    <figure aria-labelledby={titleId} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <figcaption id={titleId} className="text-sm font-medium">
          {title}
        </figcaption>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const svg = exported()
              if (svg) downloadSvg(svg, fileName(title))
            }}
          >
            Download SVG
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const svg = exported()
              if (svg) {
                downloadPng(svg, fileName(title)).catch((error: unknown) => {
                  setExportError(error instanceof Error ? error.message : String(error))
                })
              }
            }}
          >
            Download PNG
          </Button>
        </div>
      </div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      {exportError && (
        <p role="alert" className="text-sm text-destructive">
          {exportError}
        </p>
      )}
      <div ref={chart}>{children}</div>
      {legend.length > 1 && (
        <ul aria-label="Legend" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {legend.map((item) => (
            <li key={item.label} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-3 rounded-sm"
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </li>
          ))}
        </ul>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Show the data</summary>
        <Table aria-label={title} className="mt-2">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{table.rowLabel}</TableHead>
              {table.columns.map((column) => (
                <TableHead key={column} scope="col" className="text-right">
                  {column}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.map((row) => (
              <TableRow key={row.header}>
                <th scope="row" className="p-2 text-left font-medium">
                  {row.header}
                </th>
                {row.cells.map((cell, index) => (
                  <TableCell key={table.columns[index]} className="text-right tabular-nums">
                    {cell}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </figure>
  )
}
