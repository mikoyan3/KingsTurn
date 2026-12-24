import { useEffect, useRef, type ReactElement } from 'react'
import { Term } from '@/shared/components/Term.tsx'
import { nounFor } from '@/shared/lib/format.ts'
import { cn } from '@/shared/lib/utils.ts'
import type { Game, Turn } from '../api/game.ts'
import { moveLabel, moveNumber } from '../replay.ts'
import { stepKind, stepSentence, stepsBeforeMove, type StepKind } from '../steps.ts'
import { agentColour, colourName, sideShortName } from '../turnFacts.ts'
import type { Side } from '@/shared/lib/side.ts'

/**
 * Every Turn of the Game under the board (product design §11, #212), in Final mix's lanes (#254):
 * a row per side, labelled with its piece and the Model's short name, and one column per Turn, with
 * a block per step (tool call) and one more for the Move. An illegal try is a hollow block outlined
 * in Final mix's pink, so it does not depend on colour alone (research design §33.16), and the
 * column's name counts them. Choosing a column goes to that Turn. The strip is one Tab stop: ← / →
 * already step through the Turns from anywhere on the screen, and take the focus along when it is in
 * the strip.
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
  if (!first) return <p className="text-sm text-muted-foreground">No turn has been played yet.</p>
  return (
    <div className="flex w-full min-w-0 flex-col gap-1">
      <div className="flex min-w-0 gap-3">
        <div className="grid w-19 shrink-0 grid-rows-2 gap-1 text-xs">
          <LaneLabel game={game} side="white" />
          <LaneLabel game={game} side="black" />
        </div>
        {/* A fixed height that the rows share, so the scrollbar of a long Game adds none (#245). */}
        <ol
          ref={list}
          aria-label="Turns"
          className="relative grid h-[5.75rem] min-w-0 flex-1 auto-cols-[minmax(0.875rem,1.75rem)] grid-rows-2 gap-x-[3px] gap-y-1 overflow-x-auto [scrollbar-width:thin]"
        >
          {game.turns.map((turn, index) => (
            <li
              key={turn.ply}
              style={{
                gridColumn: moveNumber(turn.ply) - moveNumber(first.ply) + 1,
                gridRow: turn.color === 'white' ? 1 : 2,
              }}
            >
              <button
                type="button"
                aria-label={columnLabel(turn)}
                title={columnTitle(turn)}
                aria-current={index === selected ? 'true' : undefined}
                tabIndex={index === Math.max(selected, 0) ? 0 : -1}
                onClick={() => onSelect(index)}
                className={cn(
                  'flex size-full cursor-pointer rounded-[4px] p-0.5 outline-none hover:bg-foreground/10 focus-outline-inset',
                  index === selected && 'shadow-[0_0_0_2px_var(--foreground)]',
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
      <p className="pl-22 text-xs text-muted-foreground">
        Each column is a turn, each block a step. A hollow red block is an{' '}
        <Term exact="Illegal move attempt">illegal try</Term>.
      </p>
    </div>
  )
}

/** A row's label: the piece its side plays and the Model's short name. */
function LaneLabel({ game, side }: Readonly<{ game: Game; side: Side }>) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span
        role="img"
        aria-label={colourName(side)}
        className="grid size-6 shrink-0 place-items-center rounded-md bg-lane-piece text-lg leading-none text-lane-piece-text"
      >
        {side === 'white' ? '♔' : '♚'}
      </span>
      <span className="truncate">{sideShortName(game, side)}</span>
    </span>
  )
}

/** Blocks stacked in one column; a Turn with more gets further columns, so no block vanishes. */
const BLOCKS_PER_STACK = 5

/** A Turn's blocks, oldest at the top: a step per tool call, then the Move. */
function blocksOf(turn: Turn): StepKind[] {
  return [
    ...stepsBeforeMove(turn.tool_calls).map(stepKind),
    ...(turn.outcome === 'move' ? (['move'] as const) : []),
  ]
}

/** A Turn's blocks, bottom aligned; faint while the playback has not reached the Turn. */
function Blocks({
  turn,
  colour,
  reached,
}: Readonly<{ turn: Turn; colour: string; reached: boolean }>) {
  const blocks = blocksOf(turn)
  const stacks = Array.from({ length: Math.ceil(blocks.length / BLOCKS_PER_STACK) }, (_, stack) =>
    blocks.slice(stack * BLOCKS_PER_STACK, (stack + 1) * BLOCKS_PER_STACK),
  )
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-full items-end gap-[2px] transition-opacity duration-300 motion-reduce:transition-none',
        !reached && 'opacity-25',
      )}
    >
      {/* A Turn that ended before its first step still has a mark, to be seen and chosen. */}
      {blocks.length === 0 && <span className="h-0.5 w-full bg-muted-foreground" />}
      {stacks.map((stack, index) => (
        <span key={index} className="flex min-w-0 flex-1 flex-col justify-end gap-[2px]">
          {stack.map((block, position) => (
            <span
              key={position}
              data-block={block}
              className={cn(
                'h-1.5 shrink-0 rounded-[2px]',
                block === 'illegal' && 'border-[1.5px] border-illegal-try',
              )}
              style={block === 'illegal' ? undefined : { backgroundColor: colour }}
            />
          ))}
        </span>
      ))}
    </span>
  )
}

/** `1. e4: 1 step, 1 illegal try`: the steps before the Move, and how many were illegal tries. */
function columnLabel(turn: Turn): string {
  const steps = stepsBeforeMove(turn.tool_calls).length
  const illegal = turn.illegal_move_attempts
  return [
    `${moveLabel(turn)}: ${steps} ${nounFor(steps, 'step')}`,
    ...(illegal > 0 ? [`${illegal} ${nounFor(illegal, 'illegal try', 'illegal tries')}`] : []),
  ].join(', ')
}

/**
 * The column's steps in words for a pointer, as Final mix's lane titles give them: "2. Nf3: Tested
 * Nf3: the opponent has 27 replies, played Nf3".
 */
function columnTitle(turn: Turn): string {
  const steps = stepsBeforeMove(turn.tool_calls).map(stepSentence)
  const move = turn.outcome === 'move' ? [`played ${turn.move_san}`] : []
  const said = [...steps, ...move]
  return said.length > 0 ? `${moveLabel(turn)}: ${said.join(', ')}` : moveLabel(turn)
}
