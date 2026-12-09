import type { ReactElement } from 'react'
import type { MoveClass } from '../api/evaluations.ts'
import { buttonVariants } from '@/shared/ui/button.tsx'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'
import { moveLabel, type ReplayedMove } from '../replay.ts'
import { cn } from '@/shared/lib/utils.ts'

/**
 * The Game's moves in order; the selected one is marked with `aria-current`. A move the Referee
 * judged shows its class symbol, which a screen reader hears as the class name.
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
    <ol aria-label="Moves" className="flex flex-wrap content-start gap-1">
      {moves.map(({ turn }, index) => (
        <li key={turn.ply}>
          <button
            type="button"
            aria-current={index === selected ? 'true' : undefined}
            onClick={() => onSelect(index)}
            className={cn(
              buttonVariants({ variant: index === selected ? 'default' : 'ghost', size: 'sm' }),
              'tabular-nums',
            )}
          >
            {moveLabel(turn)}
            <ClassMark moveClass={classes.get(turn.ply)} />
          </button>
        </li>
      ))}
    </ol>
  )
}

function ClassMark({ moveClass }: { moveClass: MoveClass | undefined }) {
  if (!moveClass) return null
  const { symbol, name } = MOVE_CLASSES[moveClass]
  if (!symbol) return null
  return (
    <>
      {' '}
      <span aria-hidden="true" className="font-semibold">
        {symbol}
      </span>
      <span className="sr-only">{name}</span>
    </>
  )
}
