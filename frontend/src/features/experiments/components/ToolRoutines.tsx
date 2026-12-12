import type { ReactElement } from 'react'
import type { AgentRow } from '../agentRows.ts'
import type { LeaderboardRow } from '../api.ts'
import { routineText } from '../routineText.ts'
import { formatNumber, formatShare } from '@/shared/lib/format.ts'

/**
 * How each Agent goes about a Turn (product design §11.11): its most common Tool sequence in words,
 * then its other common ones, each with its share of the Agent's Turns.
 */
export function ToolRoutines({ rows }: Readonly<{ rows: readonly AgentRow[] }>): ReactElement {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h3 className="text-lg font-semibold">Usual routines</h3>
        <p className="text-sm text-muted-foreground">
          What each Agent does most often in one Turn, then up to four other routines. “Play” is the
          last move it submits, even if that one is rejected too.
        </p>
      </div>
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        {rows.map((agentRow) => (
          <Routine key={agentRow.row.agent.id} {...agentRow} />
        ))}
      </div>
    </section>
  )
}

function Routine({ row, name, colour }: AgentRow): ReactElement {
  const [usual, ...others] = row.tool_sequences
  const nameId = `routine-${row.agent.id}`
  return (
    <section aria-labelledby={nameId} className="flex min-w-0 flex-col gap-2">
      <h4 id={nameId} className="flex items-baseline gap-2 text-sm font-medium">
        <span
          aria-hidden="true"
          className="size-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: colour }}
        />
        <span className="wrap-anywhere">{name}</span>
      </h4>
      {usual ? (
        <div>
          <p className="text-xl font-semibold wrap-anywhere">{routineText(usual.tools)}</p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {`In ${formatShare(usual.turns, row.turns)} of its Turns (${outOf(usual, row)})`}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No Turn played yet</p>
      )}
      {others.length > 0 && (
        <ul aria-label={`Other routines of ${name}`} className="text-sm">
          {others.map((routine) => (
            <li
              key={JSON.stringify(routine.tools)}
              className="flex items-baseline justify-between gap-4 border-t py-1.5"
            >
              <span className="min-w-0 wrap-anywhere">{routineText(routine.tools)}</span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {`${formatShare(routine.turns, row.turns)} (${outOf(routine, row)})`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function outOf({ turns }: LeaderboardRow['tool_sequences'][number], row: LeaderboardRow): string {
  return `${formatNumber(turns)} of ${formatNumber(row.turns)}`
}
