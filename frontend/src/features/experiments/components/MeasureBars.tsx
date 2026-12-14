import type { ReactElement, ReactNode } from 'react'
import type { AgentRow } from '../agentRows.ts'
import { moveShares } from '../moveShares.ts'
import type { LeaderboardRow } from '../api.ts'
import { Term } from '@/shared/components/Term.tsx'

/** The longest bar, as a share of its half: room is left for the number at its end. */
const LONGEST_PERCENT = 78

interface Measure {
  readonly label: ReactNode
  readonly value: (row: LeaderboardRow) => number | null
  readonly format: (value: number) => string
  /** The value of a full-length bar; without one, the larger of the two values. */
  readonly scale?: number
}

/**
 * Final mix's measures of two Agents (E6, research design §33.11): the measures of play that tell
 * why one is ahead, each as two bars growing outwards from the centre with the numbers at their
 * outer ends. Each Agent keeps its side of the scoreboard above.
 */
const MEASURES: readonly Measure[] = [
  {
    label: 'Accuracy',
    value: (row) => row.accuracy,
    format: (value) => `${value.toFixed(0)}%`,
    scale: 100,
  },
  {
    label: 'Best or great moves',
    value: bestOrGreat,
    format: (value) => `${value.toFixed(0)}%`,
    scale: 100,
  },
  {
    label: (
      <>
        {/* Above the link that covers the tile, so the term can be read. */}
        <span className="relative z-10">
          <Term exact="Illegal move attempt">Illegal tries</Term>
        </span>{' '}
        per 100 turns
      </>
    ),
    value: (row) => row.illegal_move_attempts_per_100_turns,
    format: (value) => value.toFixed(0),
  },
  {
    // The API measures time per Turn; a Turn ends in one Move (§33.11).
    label: 'Average thinking time per move',
    value: (row) => (row.latency_per_turn_ms === null ? null : row.latency_per_turn_ms / 1000),
    format: (value) => `${value.toFixed(1)} s`,
  },
]

/** The share of `row`'s judged Moves that were best or great; `null` before one is judged. */
function bestOrGreat(row: LeaderboardRow): number | null {
  const shares = moveShares(row)
  return shares && shares.best + shares.great
}

export function MeasureBars({
  left,
  right,
}: Readonly<{ left: AgentRow; right: AgentRow }>): ReactElement {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <p aria-hidden="true" className="flex justify-between gap-3">
        <Legend agent={left} />
        <Legend agent={right} />
      </p>
      <ul aria-label="Measures" className="flex flex-col">
        {MEASURES.map((measure, index) => {
          const values = [measure.value(left.row), measure.value(right.row)] as const
          const scale = measure.scale ?? Math.max(values[0] ?? 0, values[1] ?? 0)
          return (
            <li key={index} className="grid grid-cols-2 items-center gap-x-1 gap-y-0.5">
              <p className="col-span-2 mt-2.5 text-center">{measure.label}</p>
              <Half
                agent={left}
                value={values[0]}
                scale={scale}
                format={measure.format}
                edge="left"
              />
              <Half
                agent={right}
                value={values[1]}
                scale={scale}
                format={measure.format}
                edge="right"
              />
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Legend({ agent }: Readonly<{ agent: AgentRow }>): ReactElement {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: agent.colour }} />
      <span className="truncate">{agent.name}</span>
    </span>
  )
}

/** One Agent's bar of a measure, growing away from the centre, with its number at the outer end. */
function Half({
  agent,
  value,
  scale,
  format,
  edge,
}: Readonly<{
  agent: AgentRow
  value: number | null
  scale: number
  format: (value: number) => string
  edge: 'left' | 'right'
}>): ReactElement {
  const width =
    value === null || scale === 0 ? 0 : (Math.min(value, scale) / scale) * LONGEST_PERCENT
  return (
    <div
      className={`flex items-center gap-2 font-semibold tabular-nums ${edge === 'left' ? 'flex-row-reverse' : ''}`}
    >
      <span
        aria-hidden="true"
        className={`h-3 min-w-0.5 animate-grow-x motion-reduce:animate-none ${
          edge === 'left' ? 'origin-right rounded-l-[4px]' : 'origin-left rounded-r-[4px]'
        }`}
        style={{ width: `${String(width)}%`, backgroundColor: agent.colour }}
      />
      <span>
        <span className="sr-only">{`${agent.name} `}</span>
        {value === null ? '–' : format(value)}
      </span>
    </div>
  )
}
