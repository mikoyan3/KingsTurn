import type { ReactElement } from 'react'
import type { AgentRow } from '../agentRows.ts'
import { CLASS_ORDER, classLabel, classMark, moveShares } from '../moveShares.ts'
import { formatDecimal } from '../resultsFormat.ts'
import type { MoveClass } from '@/shared/api/contract.ts'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'

/** A part of the bar narrower than this, in percent, has no room for its mark. */
const MARKED_FROM = { symbol: 5, word: 14 }

/**
 * Each Agent's Moves by class as one bar, best play on the left, for the closed tile (#218). Drawn
 * without the chart library, which the overview must not download (#214).
 */
export function MoveClassBars({ rows }: Readonly<{ rows: readonly AgentRow[] }>): ReactElement {
  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Move classes" className="flex flex-col gap-2.5 text-sm">
        {rows.map(({ row, name, colour }) => {
          const shares = moveShares(row)
          return (
            <li key={row.agent.id} className="flex flex-col gap-1">
              <div className="flex items-baseline gap-2">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: colour }}
                />
                <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {'Accuracy '}
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatDecimal(row.accuracy, 1)}
                  </span>
                </span>
              </div>
              {shares ? (
                <Bar shares={shares} />
              ) : (
                <span className="text-muted-foreground">No Move judged yet</span>
              )}
            </li>
          )
        })}
      </ul>
      <p
        aria-hidden="true"
        className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground"
      >
        {CLASS_ORDER.map((moveClass) => (
          <span key={moveClass} className="flex items-center gap-1">
            <span
              className="size-2 rounded-sm"
              style={{ backgroundColor: `var(--move-${moveClass})` }}
            />
            {classLabel(moveClass)}
          </span>
        ))}
      </p>
    </div>
  )
}

function Bar({ shares }: Readonly<{ shares: Record<MoveClass, number> }>): ReactElement {
  const parts = CLASS_ORDER.filter((moveClass) => shares[moveClass] > 0)
  return (
    <div
      role="img"
      aria-label={parts
        .map((moveClass) => `${MOVE_CLASSES[moveClass].name} ${shares[moveClass].toFixed(0)}%`)
        .join(', ')}
      className="flex h-5 origin-left animate-grow-x gap-0.5 overflow-hidden rounded-md motion-reduce:animate-none"
    >
      {parts.map((moveClass) => {
        const room = MOVE_CLASSES[moveClass].symbol ? MARKED_FROM.symbol : MARKED_FROM.word
        return (
          <span
            key={moveClass}
            className="flex min-w-0.5 items-center justify-center overflow-hidden text-xs leading-none font-bold"
            style={{
              flex: `${String(shares[moveClass])} 1 0`,
              backgroundColor: `var(--move-${moveClass})`,
              color: `var(--on-move-${moveClass})`,
            }}
          >
            {shares[moveClass] >= room && classMark(moveClass)}
          </span>
        )
      })}
    </div>
  )
}
