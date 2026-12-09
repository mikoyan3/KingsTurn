import type { ReactElement } from 'react'
import type { ExperimentResults } from '../api.ts'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table.tsx'

type ToolSequence = ExperimentResults['leaderboard'][number]['tool_sequences'][number]

const PERCENT = 100

/**
 * How each Agent goes about a Turn (product design §5, view 6): its most common sequences of tool
 * calls in one Turn, most Turns first, each with its share of the Agent's Turns. A Tool called
 * several times in a row is written once with its count (`submit_move ×3`).
 */
export function ToolSequencesTable({
  results,
}: Readonly<{ results: ExperimentResults }>): ReactElement {
  const agents = results.leaderboard.filter((row) => row.tool_sequences.length > 0)
  return (
    <Table aria-label="Most common tool sequences">
      <caption className="mb-2 caption-top text-left text-sm">
        <span className="font-medium">Most common tool sequences</span>
        <span className="block text-muted-foreground">
          Each Agent’s five most common sequences of tool calls in a Turn; skipped calls are left
          out.
        </span>
      </caption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Agent</TableHead>
          <TableHead scope="col">Sequence</TableHead>
          <TableHead scope="col" className="text-right">
            Turns
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {agents.flatMap((row) =>
          row.tool_sequences.map((sequence, index) => (
            <TableRow key={`${row.agent.id}:${JSON.stringify(sequence.tools)}`}>
              {index === 0 && (
                <th
                  scope="row"
                  rowSpan={row.tool_sequences.length}
                  className="p-2 text-left align-top font-medium"
                >
                  {row.agent.name}
                </th>
              )}
              <TableCell className="font-mono text-xs">{sequenceText(sequence)}</TableCell>
              <TableCell className="text-right tabular-nums">
                {`${String(sequence.turns)} (${String(Math.round((PERCENT * sequence.turns) / row.turns))}%)`}
              </TableCell>
            </TableRow>
          )),
        )}
      </TableBody>
    </Table>
  )
}

/** `get_board → submit_move ×2`; `no tool call` for a Turn that called none. */
function sequenceText({ tools }: ToolSequence): string {
  if (tools.length === 0) return 'no tool call'
  const runs: { tool: string; count: number }[] = []
  for (const tool of tools) {
    const last = runs.at(-1)
    if (last?.tool === tool) last.count += 1
    else runs.push({ tool, count: 1 })
  }
  return runs.map(({ tool, count }) => (count > 1 ? `${tool} ×${String(count)}` : tool)).join(' → ')
}
