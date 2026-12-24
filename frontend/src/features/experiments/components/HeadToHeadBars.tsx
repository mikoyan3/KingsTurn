import type { ReactElement } from 'react'
import { DRAW_COLOUR, type Pairing } from '../pairings.ts'
import { nounFor } from '@/shared/lib/format.ts'

/**
 * Each pairing as one bar split into the first Agent's wins, the draws and the second Agent's wins,
 * in the Agents' colours, with the numbers in words below it. Drawn without the chart library, so
 * the overview does not download it; the opened tile has the same as a downloadable graph.
 */
export function HeadToHeadBars({
  pairings,
}: Readonly<{ pairings: readonly Pairing[] }>): ReactElement {
  return (
    <ul aria-label="Head to head" className="flex flex-col gap-5">
      {pairings.map(({ first, second, record }) => (
        <li key={`${first.id}:${second.id}`} className="flex flex-col gap-1.5">
          <p className="flex justify-between gap-4 text-sm font-medium">
            <span className="min-w-0 wrap-anywhere">{first.name}</span>
            <span className="min-w-0 text-right wrap-anywhere">{second.name}</span>
          </p>
          <div
            aria-hidden="true"
            className="flex h-5 origin-left animate-grow-x gap-0.5 overflow-hidden rounded-full motion-reduce:animate-none"
          >
            <Segment share={record.wins} colour={first.colour} />
            <Segment share={record.draws} colour={DRAW_COLOUR} />
            <Segment share={record.losses} colour={second.colour} />
          </div>
          <p className="flex justify-between gap-2 text-sm text-muted-foreground tabular-nums">
            <span>{counted(record.wins, 'win')}</span>
            <span>{counted(record.draws, 'draw')}</span>
            <span>{counted(record.losses, 'win')}</span>
          </p>
        </li>
      ))}
    </ul>
  )
}

function Segment({ share, colour }: Readonly<{ share: number; colour: string }>) {
  if (share === 0) return null
  return <span style={{ flexGrow: share, backgroundColor: colour }} />
}

/** `1 win`, `0 draws`. */
function counted(count: number, what: string): string {
  return `${String(count)} ${nounFor(count, what)}`
}
