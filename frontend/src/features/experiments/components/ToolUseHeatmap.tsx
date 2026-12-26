import type { ReactElement } from 'react'
import type { AgentRow } from '../agentRows.ts'
import type { OfferedTools } from '../offeredTools.ts'
import { AgentDot } from './AgentMark.tsx'
import { Term } from '@/shared/components/Term.tsx'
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
import { formatDecimal } from '@/shared/lib/format.ts'

/**
 * Final mix's one blue hue (Final mix comparison E9, research design §33.15): every offered cell at
 * least this faint, the most calls per Turn this much stronger (`rgba(95,130,245, .1 + v × .4)`).
 */
const TINT_PERCENT = { least: 10, range: 40 } as const

/** The tint of the busiest cell, whose number must still read at 4.5:1 (tokens.test.ts, #264). */
export const STRONGEST_TINT_PERCENT = TINT_PERCENT.least + TINT_PERCENT.range

/** Calls per Turn below this would be rounded to 0.00, as if the Tool was never called. */
const SMALLEST_SHOWN = 0.005

/**
 * How often each Agent calls each of `tools` per Turn (product design §11.11): a table whose cells
 * are tinted on one hue by their share of its largest rate. Every cell has its number, or says that
 * the Agent was not offered the Tool. A Tool it was not offered can still have a number: the Model
 * called it, and the call was Malformed. In a `tile` it is dense and leaves the total out, so that the
 * overview fits the screen; the Tools' real names are one focus away in the `full` one only.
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
    return <p className="text-sm text-muted-foreground">No agent called a tool.</p>
  }
  const largest = Math.max(
    ...rows.flatMap(({ row }) => tools.map((tool) => callRate(row, tool) ?? 0)),
  )
  const cellClassName = size === 'tile' ? 'px-1 py-3.5' : 'px-1.5 py-2'
  const headClassName = cn(
    size === 'tile' ? 'px-1 py-0.5 text-sm' : 'px-1.5 py-2 text-sm',
    'h-auto text-center align-bottom font-normal whitespace-normal',
  )
  return (
    <Table
      aria-label="Tool calls per turn"
      // Final mix's cells stand apart with round corners.
      className="border-separate border-spacing-[3px] [&_tr]:border-0"
    >
      <TableHeader>
        <TableRow>
          <TableHead scope="col">
            <span className="sr-only">Agent</span>
          </TableHead>
          {tools.map((tool) => (
            <TableHead
              key={tool}
              scope="col"
              className={cn(headClassName, 'text-muted-foreground')}
            >
              {size === 'full' ? <ToolHeading tool={tool} /> : toolName(tool)}
            </TableHead>
          ))}
          {size === 'full' && (
            <TableHead scope="col" className={headClassName}>
              All tools
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ row, name, colour }) => (
          <TableRow key={row.agent.id}>
            <th scope="row" className={cn('text-left font-normal', cellClassName, 'pl-0')}>
              <span className="flex items-baseline gap-2">
                <AgentDot colour={colour} />
                <span className="wrap-anywhere">{name}</span>
              </span>
            </th>
            {tools.map((tool) => (
              <RateCell
                key={tool}
                rate={callRate(row, tool)}
                largest={largest}
                isOffered={offered.get(row.agent.id)?.includes(tool) !== false}
                className={cellClassName}
              />
            ))}
            {size === 'full' && (
              <TableCell className={cn(cellClassName, 'text-center font-semibold tabular-nums')}>
                {formatRate(row.tool_calls_per_turn)}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** A Tool by its plain name, its real name one focus away; one without a plain name needs no more. */
function ToolHeading({ tool }: Readonly<{ tool: string }>): ReactElement {
  const name = toolName(tool)
  if (name === tool) return <>{name}</>
  return (
    <Term exact={tool} lead="Real name">
      {name}
    </Term>
  )
}

/** An Agent's calls of one Tool per Turn, tinted by their share of the `largest` rate. */
function RateCell({
  rate,
  largest,
  isOffered,
  className,
}: Readonly<{
  rate: number | null
  largest: number
  isOffered: boolean
  className: string
}>): ReactElement {
  const share = rate && largest ? rate / largest : 0
  const tint = Math.round(TINT_PERCENT.least + share * TINT_PERCENT.range)
  return (
    <TableCell
      className={cn(
        className,
        'rounded-md text-center font-semibold whitespace-normal tabular-nums',
      )}
      style={{
        backgroundColor:
          !isOffered && !rate
            ? undefined
            : `color-mix(in oklab, var(--heatmap) ${String(tint)}%, transparent)`,
      }}
    >
      {(isOffered || rate !== 0) && formatRate(rate)}
      {!isOffered && (
        <span className="block text-xs leading-tight text-muted-foreground">not offered</span>
      )}
    </TableCell>
  )
}

function formatRate(rate: number | null): string {
  return rate !== null && rate > 0 && rate < SMALLEST_SHOWN ? '<0.01' : formatDecimal(rate, 2)
}
