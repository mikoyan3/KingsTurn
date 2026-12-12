import { useEffect, useRef, type ReactElement } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import type { Game, Turn } from '../api/game.ts'
import { moveLabel } from '../replay.ts'
import { agentColour } from '../turnFacts.ts'

/**
 * Every Turn of the Game under the board (product design §11, #212): one column per Turn, White's in
 * the upper row and Black's in the lower, with one block per step (tool call). An Illegal move attempt
 * is a hollow red block, so it does not depend on colour alone, and the column's name counts them.
 * Choosing a column goes to that Turn. The strip is one Tab stop: ← / → already step through the
 * Turns from anywhere on the screen, and take the focus along when it is in the strip.
 */
export function TurnStrip({
  game,
  selected,
  onSelect,
}: Readonly<{
  game: Game
  /** The index of the Turn in focus; −1 before the first. */
  selected: number
  onSelect: (index: number) => void
}>): ReactElement {
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const strip = list.current
    const column = strip?.children[selected]
    if (!strip || !(column instanceof HTMLElement)) return
    // Not `scrollIntoView`, which would scroll the page too.
    strip.scrollLeft = column.offsetLeft - (strip.clientWidth - column.clientWidth) / 2
    if (strip.contains(document.activeElement)) {
      column.querySelector('button')?.focus({ preventScroll: true })
    }
  }, [selected])

  const [first] = game.turns
  if (!first) return <p className="text-sm text-muted-foreground">No Turn has been played yet.</p>
  return (
    <div className="flex w-full min-w-0 flex-col gap-1">
      <div className="flex min-w-0 gap-2">
        <div
          aria-hidden="true"
          className="grid shrink-0 grid-rows-2 items-center text-xs text-muted-foreground"
        >
          <span>White</span>
          <span>Black</span>
        </div>
        {/* A fixed height that the rows share, so the scrollbar of a long Game adds none (#245). */}
        <ol
          ref={list}
          aria-label="Turns"
          className="relative grid h-[4.625rem] min-w-0 flex-1 auto-cols-[minmax(0.875rem,1.75rem)] grid-rows-2 gap-0.5 overflow-x-auto [scrollbar-width:thin]"
        >
          {game.turns.map((turn, index) => (
            <li
              key={turn.ply}
              style={{
                gridColumn: moveNumber(turn) - moveNumber(first) + 1,
                gridRow: turn.color === 'white' ? 1 : 2,
              }}
            >
              <button
                type="button"
                aria-label={columnLabel(turn)}
                title={columnLabel(turn)}
                aria-current={index === selected ? 'true' : undefined}
                tabIndex={index === Math.max(selected, 0) ? 0 : -1}
                onClick={() => onSelect(index)}
                className={cn(
                  'flex size-full cursor-pointer rounded-sm border border-transparent p-0.5 outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                  index === selected && 'border-foreground bg-foreground/15',
                )}
              >
                <Blocks
                  turn={turn}
                  colour={agentColour(game, turn.color)}
                  reached={index <= selected}
                />
              </button>
            </li>
          ))}
        </ol>
      </div>
      <p className="text-xs text-muted-foreground">
        Each column is a Turn, each block a step. Hollow red blocks are Illegal move attempts.
      </p>
    </div>
  )
}

/** Steps stacked in one column; a Turn with more gets further columns, so no block vanishes. */
const STEPS_PER_STACK = 8

/** A Turn's steps, bottom up; paler while the playback has not reached the Turn. */
function Blocks({
  turn,
  colour,
  reached,
}: Readonly<{ turn: Turn; colour: string; reached: boolean }>) {
  const steps = turn.tool_calls
  const stacks = Math.max(1, Math.ceil(steps.length / STEPS_PER_STACK))
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-full auto-rows-[minmax(0,0.5rem)] content-end gap-px',
        !reached && 'opacity-50',
      )}
      style={{ gridTemplateColumns: `repeat(${stacks}, minmax(0, 1fr))` }}
    >
      {/* A Turn that ended before its first step still has a mark, to be seen and chosen. */}
      {steps.length === 0 && <span className="h-0.5 self-end bg-muted-foreground" />}
      {[...steps]
        .reverse()
        .map((call) =>
          call.validity === 'illegal_move' ? (
            <span key={call.sequence} className="rounded-[2px] border-[1.5px] border-destructive" />
          ) : (
            <span
              key={call.sequence}
              className="rounded-[2px]"
              style={{ backgroundColor: colour }}
            />
          ),
        )}
    </span>
  )
}

const moveNumber = (turn: Turn): number => Math.ceil(turn.ply / 2)

/** `1. e4: 2 steps, 1 Illegal move attempt`. */
function columnLabel(turn: Turn): string {
  const steps = turn.tool_calls.length
  const illegal = turn.illegal_move_attempts
  return [
    `${moveLabel(turn)}: ${steps} ${steps === 1 ? 'step' : 'steps'}`,
    ...(illegal > 0
      ? [`${illegal} ${illegal === 1 ? 'Illegal move attempt' : 'Illegal move attempts'}`]
      : []),
  ].join(', ')
}
