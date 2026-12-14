import type { ReactElement } from 'react'
import type { AgentRow } from '../agentRows.ts'
import type { LeaderboardRow } from '../api.ts'
import { routineSteps } from '../routineSteps.ts'
import { formatNumber, formatShare } from '@/shared/lib/format.ts'
import { cn } from '@/shared/lib/utils.ts'

type Routine = LeaderboardRow['tool_sequences'][number]

/**
 * How each Agent goes about a Turn (product design §11.11), in Final mix's look (E11): its usual
 * routine as chips joined by "then" with its share of the turns, then its other common routines as
 * smaller rows of chips.
 */
export function ToolRoutines({ rows }: Readonly<{ rows: readonly AgentRow[] }>): ReactElement {
  return (
    <section aria-label="Usual routines" className="flex flex-col gap-4">
      <div className="grid items-start gap-x-8 gap-y-8 md:grid-cols-2">
        {rows.map((agentRow) => (
          <AgentRoutines key={agentRow.row.agent.id} {...agentRow} />
        ))}
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">
        “Play” is the last move an agent submits in a turn, even if that one is rejected too.
      </p>
    </section>
  )
}

function AgentRoutines({ row, name, colour }: AgentRow): ReactElement {
  const [usual, ...others] = row.tool_sequences
  const nameId = `routine-${row.agent.id}`
  return (
    <section aria-labelledby={nameId} className="flex min-w-0 flex-col gap-3">
      <h3 id={nameId} className="flex items-baseline gap-2 text-lg font-semibold">
        <span
          aria-hidden="true"
          className="size-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: colour }}
        />
        <span className="wrap-anywhere">{`The usual routine of ${name}`}</span>
      </h3>
      {usual ? (
        <div className="flex flex-col gap-2.5">
          <Steps routine={usual} size="usual" />
          <p className="text-sm text-muted-foreground tabular-nums">
            {`In ${formatShare(usual.turns, row.turns)} of its turns (${outOf(usual, row)})`}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No turn played yet</p>
      )}
      {others.length > 0 && (
        <ul aria-label={`Other routines of ${name}`} className="flex flex-col text-sm">
          {others.map((routine, index) => (
            <li
              key={JSON.stringify(routine.tools)}
              aria-label={`Other routine ${String(index + 1)}`}
              className="flex items-center justify-between gap-4 border-t py-2"
            >
              <Steps routine={routine} size="other" />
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

/** A routine's steps as Final mix's chips, each after the first preceded by "then". */
function Steps({
  routine,
  size,
}: Readonly<{ routine: Routine; size: 'usual' | 'other' }>): ReactElement {
  return (
    <ol aria-label="Steps" className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5">
      {routineSteps(routine.tools).map((step, index) => (
        <li key={`${String(index)}-${step}`} className="flex items-center gap-2.5">
          {index > 0 && <span className="text-muted-foreground">then</span>}
          <span
            className={cn(
              'rounded-[10px] bg-foreground/11 wrap-anywhere',
              size === 'other' ? 'px-2.5 py-1 text-sm' : 'px-3.5 py-1.75',
            )}
          >
            {step}
          </span>
        </li>
      ))}
    </ol>
  )
}

function outOf({ turns }: Routine, row: LeaderboardRow): string {
  return `${formatNumber(turns)} of ${formatNumber(row.turns)}`
}
