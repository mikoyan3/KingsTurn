import type { ReactElement } from 'react'
import type { ExperimentResults } from '../api.ts'
import { formatDecimal } from '../resultsFormat.ts'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table.tsx'

/** The strongest tint, for the most calls per Turn in the table (kingsturn-ui: matrix tables). */
const MAX_TINT_PERCENT = 55

/**
 * How each Agent uses its Tools (product design §5, view 5): calls of each Tool per Turn, the
 * cell tinted on one hue by its share of the table's largest rate. The number is in every cell,
 * so the tint is never the only signal. A Tool name the Harness lacks can appear: the Model
 * called it, and the call was Malformed.
 */
export function ToolUseHeatmap({
  results,
}: Readonly<{ results: ExperimentResults }>): ReactElement {
  const tools = [
    ...new Set(results.leaderboard.flatMap((row) => Object.keys(row.tool_calls_per_turn_by_tool))),
  ].sort()
  if (tools.length === 0) {
    return (
      <section aria-label="Tool use" className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Tool use</h3>
        <p className="text-sm text-muted-foreground">No Agent called a Tool.</p>
      </section>
    )
  }
  const largest = Math.max(
    ...results.leaderboard.flatMap((row) => Object.values(row.tool_calls_per_turn_by_tool)),
  )

  return (
    <Table aria-label="Tool use">
      <caption className="mb-2 caption-top text-left text-sm">
        <span className="font-medium">Tool use</span>
        <span className="block text-muted-foreground">
          Calls of each Tool per Turn; skipped calls are not counted. A darker cell, more calls.
        </span>
      </caption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">
            <span className="sr-only">Agent</span>
          </TableHead>
          {tools.map((tool) => (
            <TableHead key={tool} scope="col" className="text-right font-mono text-xs">
              {tool}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {results.leaderboard.map((row) => (
          <TableRow key={row.agent.id}>
            <th scope="row" className="p-2 text-left font-medium">
              {row.agent.name}
            </th>
            {tools.map((tool) => {
              // No Turns: nothing to divide by, a dash (research design §18), not 0.
              const rate = row.turns ? (row.tool_calls_per_turn_by_tool[tool] ?? 0) : null
              const tint = Math.round(((rate ?? 0) / largest) * MAX_TINT_PERCENT)
              return (
                <TableCell
                  key={tool}
                  className="text-right tabular-nums"
                  style={{
                    backgroundColor: `color-mix(in oklab, var(--chart-1) ${String(tint)}%, transparent)`,
                  }}
                >
                  {formatDecimal(rate, 2)}
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
