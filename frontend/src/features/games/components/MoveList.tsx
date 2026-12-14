import type { ReactElement } from 'react'
import type { MoveClass } from '../api/evaluations.ts'
import { movePrefix, movesByNumber, turnText, type ReplayedMove } from '../replay.ts'
import { cn } from '@/shared/lib/utils.ts'
import { ClassMark } from './ClassMark.tsx'

/**
 * The Game's moves in Final mix's grid (research design §33.8): one row per move number, its number,
 * then White's and Black's Move. The selected one is on orange and marked with `aria-current`. A
 * move the Referee judged shows its class symbol, which a screen reader hears as the class name.
 * Each button is named "1. e4" / "1… e5"; the number before the Move is for screen readers, since
 * the row shows it once. A row is a subgrid, not `display: contents`, so it stays a list item.
 */
export function MoveList({
  moves,
  selected,
  onSelect,
  classes = new Map(),
}: Readonly<{
  moves: readonly ReplayedMove[]
  selected: number
  onSelect: (index: number) => void
  /** The class of each judged move, by ply. */
  classes?: ReadonlyMap<number, MoveClass>
}>): ReactElement {
  return (
    <ol aria-label="Moves" className="grid grid-cols-[34px_1fr_1fr] gap-1">
      {movesByNumber(moves).map(({ number, moves: row }) => (
        <li key={number} className="col-span-3 grid grid-cols-subgrid">
          <span aria-hidden="true" className="py-1.25 text-sm text-muted-foreground tabular-nums">
            {number}
          </span>
          {row.map(({ move: { turn }, index }) => (
            <button
              key={turn.ply}
              type="button"
              aria-current={index === selected ? 'true' : undefined}
              onClick={() => onSelect(index)}
              className={cn(
                'rounded-lg px-2.25 py-1.25 text-left text-sm tabular-nums outline-none hover:bg-foreground/10 focus-outline',
                // Black's Move stays in its column when White's is missing (a Game from a position).
                turn.color === 'black' && 'col-start-3',
                index === selected && 'bg-move-current hover:bg-move-current',
              )}
            >
              {/* The space stays outside: a screen reader drops one at the end of hidden text. */}
              <span className="sr-only">{movePrefix(turn)}</span> {turnText(turn)}
              <ClassMark moveClass={classes.get(turn.ply)} />
            </button>
          ))}
        </li>
      ))}
    </ol>
  )
}
