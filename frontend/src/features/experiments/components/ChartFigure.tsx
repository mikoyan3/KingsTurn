import { useId, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react'
import { downloadPng, downloadSvg, fileName } from '../chartDownload.ts'
import { chartSvg, LINE_SWATCH_PX, type ChartExport, type LegendItem } from '../chartExport.ts'
import { cn } from '@/shared/lib/utils.ts'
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

/** The height of the piece of line that stands for a series in the legend. */
const LINE_BOX_PX = 4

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
 * SVG and PNG downloads in the light theme (#32). With a `finding`, that is the title and what the
 * chart shows is the line below it (#218). Its four parts are grid rows, so that charts side by side
 * in a grid can line up with `grid-rows-subgrid`.
 */
export function ChartFigure({
  title,
  finding,
  note,
  config,
  legend,
  table,
  className,
  children,
}: Readonly<{
  /** What the chart shows; also the name of its table and its files. */
  title: string
  /** What the chart tells, by the fixed rules of `findings.ts`. */
  finding?: string
  /** A line under the title: units, scale, what is left out. */
  note?: string
  config: ChartConfig
  legend: readonly LegendItem[]
  table: ChartTable
  className?: string
  children: ReactNode
}>): ReactElement {
  const titleId = useId()
  const findingId = useId()
  const chart = useRef<HTMLDivElement>(null)

  return (
    <figure
      aria-labelledby={finding === undefined ? titleId : `${findingId} ${titleId}`}
      className={cn('flex min-w-0 flex-col gap-2', className)}
    >
      <figcaption className="flex flex-col gap-1">
        {finding !== undefined && (
          // Final mix titles each graph with its finding (Final mix comparison E11).
          <h3 id={findingId} className="font-sans text-base font-semibold wrap-anywhere">
            {finding}
          </h3>
        )}
        <span
          id={titleId}
          className={
            finding === undefined ? 'text-sm font-medium' : 'text-sm text-muted-foreground'
          }
        >
          {title}
        </span>
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </figcaption>
      <div ref={chart} className="min-w-0">
        {children}
      </div>
      <div>
        {legend.length > 1 && (
          <ul aria-label="Legend" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {legend.map((item) => (
              <li key={item.label} className="flex items-center gap-1.5">
                <Swatch item={item} />
                {item.label}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <ChartDownloads
          chart={chart}
          name={fileName(title)}
          contents={
            finding === undefined
              ? { title, config, legend }
              : { title: finding, subject: title, config, legend }
          }
        />
        <ChartData title={title} table={table} />
      </div>
    </figure>
  )
}

/** The SVG and PNG buttons of the chart drawn inside `chart`, and why a download failed. */
function ChartDownloads({
  chart,
  name,
  contents,
}: Readonly<{
  chart: RefObject<HTMLDivElement | null>
  /** The files' name, without its ending. */
  name: string
  contents: ChartExport
}>): ReactElement {
  const [exportError, setExportError] = useState<string>()

  function exportedSvg(): string | undefined {
    const svg = chart.current?.querySelector('svg.recharts-surface')
    if (!(svg instanceof SVGSVGElement)) {
      setExportError('The chart is not drawn yet.')
      return undefined
    }
    setExportError(undefined)
    return chartSvg(svg, contents)
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const svg = exportedSvg()
            if (svg) downloadSvg(svg, name)
          }}
        >
          Download SVG
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const svg = exportedSvg()
            if (svg) {
              downloadPng(svg, name).catch((error: unknown) => {
                setExportError(error instanceof Error ? error.message : String(error))
              })
            }
          }}
        >
          Download PNG
        </Button>
      </div>
      {exportError && (
        <p role="alert" className="text-sm text-destructive">
          {exportError}
        </p>
      )}
    </>
  )
}

/** The chart's numbers, under "Show the data". */
function ChartData({ title, table }: Readonly<{ title: string; table: ChartTable }>): ReactElement {
  return (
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
  )
}

/** A block of colour, or a piece of the line for a series drawn as one. */
function Swatch({ item }: Readonly<{ item: LegendItem }>): ReactElement {
  if (item.dash === undefined) {
    return (
      <span aria-hidden className="size-3 rounded-sm" style={{ backgroundColor: item.color }} />
    )
  }
  return (
    <svg aria-hidden="true" width={LINE_SWATCH_PX} height={LINE_BOX_PX}>
      <line
        x2={LINE_SWATCH_PX}
        y1={LINE_BOX_PX / 2}
        y2={LINE_BOX_PX / 2}
        stroke={item.color}
        strokeWidth={2}
        strokeDasharray={item.dash}
      />
    </svg>
  )
}
