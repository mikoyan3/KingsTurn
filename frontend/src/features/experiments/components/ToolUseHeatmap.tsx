import type { ReactElement } from 'react'
import type { AgentRow } from '../agentRows.ts'
import type { OfferedTools } from '../offeredTools.ts'
import { formatDecimal } from '../resultsFormat.ts'
import { toolName } from '@/shared/lib/toolNames.ts'
import { callRate } from '../toolUse.ts'
import { cn } from '@/shared/lib/utils.ts'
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
/** Calls per Turn below this would be rounded to 0.00, as if the Tool was never called. */
const SMALLEST_SHOWN = 0.005

/**
 * How often each Agent calls each of `tools` per Turn (product design §11.11): a table whose cells
 * are tinted on one hue by their share of its largest rate. Every cell has its number, or says that
 * the Agent was not offered the Tool. A Tool it was not offered can still have a number: the Model
 * called it, and the call was Malformed. In a `tile` it is dense and leaves the total out, so that the
 * overview fits the screen.
 */
export function ToolUseHeatmap({
  rows,
  tools,
  offered,
  size,
}: Readonly<{
  rows: readonly AgentRow[]
  tools: readonly string[]
  offered: OfferedTools
  size: 'tile' | 'full'
}>): ReactElement {
  if (tools.length === 0) {
    return <p className="text-sm text-muted-foreground">No Agent called a Tool.</p>
  }
  const largest = Math.max(
    ...rows.flatMap(({ row }) => tools.map((tool) => callRate(row, tool) ?? 0)),
  )
  const cell = size === 'tile' ? 'px-1 py-0.5' : 'px-1.5 py-2'
  const head = cn(cell, 'h-auto text-center align-bottom text-xs whitespace-normal')
  return (
    <Table aria-label="Tool calls per Turn">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">
            <span className="sr-only">Agent</span>
          </TableHead>
          {tools.map((tool) => (
            <TableHead
              key={tool}
              scope="col"
              title={tool}
              className={cn(head, 'text-muted-foreground')}
            >
              {toolName(tool)}
            </TableHead>
          ))}
          {size === 'full' && (
            <TableHead scope="col" className={head}>
              All Tools
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ row, name, colour }) => (
          <TableRow key={row.agent.id}>
            <th
              scope="row"
              className={cn('text-left font-medium', cell, 'pl-0', size === 'tile' && 'text-xs')}
            >
              <span className="flex items-baseline gap-2">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: colour }}
                />
                <span className="wrap-anywhere">{name}</span>
              </span>
            </th>
            {tools.map((tool) => {
              const rate = callRate(row, tool)
              const isMissing = offered.get(row.agent.id)?.includes(tool) === false
              const tint = rate ? Math.round((rate / largest) * MAX_TINT_PERCENT) : 0
              return (
                <TableCell
                  key={tool}
                  className={cn(cell, 'text-center whitespace-normal tabular-nums')}
                  style={{
                    backgroundColor: `color-mix(in oklab, var(--chart-1) ${String(tint)}%, transparent)`,
                  }}
                >
                  {(!isMissing || rate !== 0) && formatRate(rate)}
                  {isMissing && (
                    <span className="block text-xs leading-tight text-muted-foreground">
                      not offered
                    </span>
                  )}
                </TableCell>
              )
            })}
            {size === 'full' && (
              <TableCell className={cn(cell, 'text-center font-semibold tabular-nums')}>
                {formatRate(row.tool_calls_per_turn)}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function formatRate(rate: number | null): string {
  return rate !== null && rate > 0 && rate < SMALLEST_SHOWN ? '<0.01' : formatDecimal(rate, 2)
}
