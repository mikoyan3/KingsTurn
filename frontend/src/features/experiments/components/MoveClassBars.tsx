import type { ReactElement } from 'react'
import type { AgentRow } from '../agentRows.ts'
import { CLASS_ORDER, classMark, moveShares } from '../moveShares.ts'
import type { MoveClass } from '@/shared/api/contract.ts'
import { Term } from '@/shared/components/Term.tsx'
import { capitalised } from '@/shared/lib/format.ts'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'

/** A part of the bar narrower than this, in percent, has no room for its mark. */
const MARKED_FROM = { symbol: 5, word: 14 }

/**
 * Each Agent's Moves by class as one bar, best play on the left, for the closed tile (#218), in
 * Final mix's shape (Final mix comparison E8, research design §33.16): the name, a 24px bar of
 * parts 2px apart with 3px corners, and a key under them. The class symbols stay on the parts and
 * in the key, so a class is never told by its colour alone. Drawn without the chart library, which
 * the overview must not download (#214).
 */
export function MoveClassBars({ rows }: Readonly<{ rows: readonly AgentRow[] }>): ReactElement {
  return (
    <div className="flex flex-col">
      <ul aria-label="Move classes" className="flex flex-col">
        {rows.map(({ row, name }) => {
          const shares = moveShares(row)
          return (
            <li key={row.agent.id} className="flex flex-col">
              <span className="text-sm wrap-anywhere">{name}</span>
              {shares ? (
                <Bar shares={shares} />
              ) : (
                <span className="mt-1 mb-3.5 text-sm text-muted-foreground">
                  No move judged yet
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <ul
        aria-label="Move classes key"
        // Above the link that covers the tile, so the terms can be read.
        className="relative z-10 flex flex-wrap gap-x-3.5 gap-y-1 self-start text-sm text-muted-foreground"
      >
        {CLASS_ORDER.map((moveClass) => (
          <li key={moveClass} className="flex items-center">
            <span
              aria-hidden="true"
              className="mr-1.5 size-2.5 rounded-[3px]"
              style={{ backgroundColor: MOVE_CLASSES[moveClass].colour }}
            />
            <KeyWord moveClass={moveClass} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Final mix's word for a class ("Inaccurate"), a `Term` where it replaces the class's name (research
 * design §33.3).
 */
function KeyWord({ moveClass }: Readonly<{ moveClass: MoveClass }>): ReactElement {
  const { symbol, name, word } = MOVE_CLASSES[moveClass]
  const shown = capitalised(word)
  return (
    <>
      {name.toLowerCase().startsWith(word) ? shown : <Term exact={name}>{shown}</Term>}
      {symbol && ` ${symbol}`}
    </>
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
      className="mt-1.25 mb-3.5 flex h-6 origin-left animate-grow-x gap-0.5 motion-reduce:animate-none"
    >
      {parts.map((moveClass) => {
        const room = MOVE_CLASSES[moveClass].symbol ? MARKED_FROM.symbol : MARKED_FROM.word
        return (
          <span
            key={moveClass}
            className="flex min-w-0.5 items-center justify-center overflow-hidden rounded-[3px] text-xs leading-none font-bold"
            style={{
              flex: `${String(shares[moveClass])} 1 0`,
              backgroundColor: MOVE_CLASSES[moveClass].colour,
              color: MOVE_CLASSES[moveClass].onColour,
            }}
          >
            {shares[moveClass] >= room && classMark(moveClass)}
          </span>
        )
      })}
    </div>
  )
}
