import { buttonVariants } from '@/components/ui/button.tsx'
import { moveLabel, type ReplayedMove } from '@/lib/replay.ts'
import { cn } from '@/lib/utils.ts'

/** The Game's moves in order; the selected one is marked with `aria-current`. */
export function MoveList({
  moves,
  selected,
  onSelect,
}: {
  moves: ReplayedMove[]
  selected: number
  onSelect: (index: number) => void
}) {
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
          </button>
        </li>
      ))}
    </ol>
  )
}
