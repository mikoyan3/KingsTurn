import type { ReactElement } from 'react'
import type { ExperimentResults } from '../api.ts'
import { formatRecord } from '../resultsFormat.ts'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table.tsx'

type Cell = ExperimentResults['head_to_head'][number]

/** The strongest tint, for a pairing the row Agent won every Game of (kingsturn-ui: matrix tables). */
const MAX_TINT_PERCENT = 45

/**
 * Who beats whom (product design §5, view 2): each row Agent's wins–draws–losses against each
 * column Agent, the background tinted by the row Agent's score in that pairing. The text carries
 * the result, so the tint is never the only signal.
 */
export function HeadToHeadMatrix({
  results,
}: Readonly<{ results: ExperimentResults }>): ReactElement {
  const agents = results.leaderboard.map((row) => row.agent)
  const cells = new Map(
    results.head_to_head.map((cell) => [key(cell.agent_id, cell.opponent_id), cell]),
  )

  return (
    <Table aria-label="Head-to-head">
      <caption className="mb-2 caption-top text-left text-sm text-muted-foreground">
        Each row Agent’s wins–draws–losses against each column Agent.
      </caption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">
            <span className="sr-only">Agent</span>
          </TableHead>
          {agents.map((opponent) => (
            <TableHead key={opponent.id} scope="col" className="text-muted-foreground">
              {opponent.name}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {agents.map((agent) => (
          <TableRow key={agent.id}>
            <th scope="row" className="p-2 text-left font-medium">
              {agent.name}
            </th>
            {agents.map((opponent) => (
              <MatrixCell
                key={opponent.id}
                isSelf={agent.id === opponent.id}
                cell={cells.get(key(agent.id, opponent.id))}
              />
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function MatrixCell({
  isSelf,
  cell,
}: Readonly<{ isSelf: boolean; cell: Cell | undefined }>): ReactElement {
  if (isSelf) return <TableCell className="text-center text-muted-foreground">—</TableCell>
  if (!cell) return <TableCell className="text-center text-muted-foreground">not played</TableCell>
  const games = cell.wins + cell.draws + cell.losses
  const score = (cell.wins + cell.draws / 2) / games
  return (
    <TableCell
      className="text-center tabular-nums"
      style={{
        backgroundColor: `color-mix(in oklab, var(--chart-1) ${String(Math.round(score * MAX_TINT_PERCENT))}%, transparent)`,
      }}
    >
      {formatRecord(cell)}
    </TableCell>
  )
}

function key(agentId: string, opponentId: string): string {
  return `${agentId}:${opponentId}`
}
