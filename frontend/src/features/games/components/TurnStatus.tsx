import { useId, type ReactElement } from 'react'
import { formatWords } from '@/shared/lib/format.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import type { Game, ToolCall, Turn } from '../api/game.ts'
import { turnWords, type Words } from '../steps.ts'
import { agentColour, asksForExplanation, sideLabel, thinkingMs } from '../turnFacts.ts'
import { HowItDecided } from './HowItDecided.tsx'

/**
 * What an Agent panel shows (#212), in Final mix's look (#254): a small heading with the Turn's
 * move number and its real thinking time ("Move 8, thought for 3.9 s"), or "Move 8, thinking" with
 * three bouncing dots while it is decided; then the Model's words and its steps.
 */

/**
 * An Agent thinking: the Turn being replayed, or the Turn in progress once the viewer has caught
 * up with a live Game. Shows the steps so far and, once the playback reaches them, the Model's
 * words under the real thinking time, so a slowed playback is not mistaken for a slow Model.
 */
export function ThinkingStatus({
  ply,
  colour,
  words = [],
  toolCalls,
  realMs,
}: Readonly<{
  /** The ply of the Turn being decided. */
  ply: number
  colour: string
  /** The Model's words: given once the playback has reached them. */
  words?: readonly Words[]
  toolCalls: readonly ToolCall[]
  /** The real thinking time of a stored Turn once the playback has reached its words. */
  realMs?: number | undefined
}>): ReactElement {
  const labelId = useId()
  const decided = realMs !== undefined
  return (
    <div role="status" aria-labelledby={labelId} className="flex flex-col gap-4">
      <p id={labelId} className="text-sm text-muted-foreground">
        {decided ? thought(ply, realMs) : `Move ${moveNumber(ply)}, thinking`}
        {!decided && <Dots colour={colour} />}
      </p>
      <HowItDecided words={words} toolCalls={toolCalls} colour={colour} />
    </div>
  )
}

/** A complete Turn: its heading, the Model's words, its steps and how it ended, in bold. */
export function PlayedTurn({ game, turn }: Readonly<{ game: Game; turn: Turn }>): ReactElement {
  return (
    <section
      aria-label={`How ${sideLabel(game, turn.color)} decided`}
      className="flex flex-col gap-4"
    >
      <p className="text-sm text-muted-foreground">{thought(turn.ply, thinkingMs(turn))}</p>
      <HowItDecided
        words={turnWords(turn, asksForExplanation(game, turn.color))}
        toolCalls={turn.tool_calls}
        colour={agentColour(game, turn.color)}
        ending={ending(turn)}
      />
    </section>
  )
}

/** How a complete Turn ended, as its last step: its Move, or why there was none. */
function ending(turn: Turn): string {
  switch (turn.outcome) {
    case 'move':
      return `Played ${turn.move_san}`
    case 'forfeit':
      return `Forfeited the game: ${formatWords(turn.forfeit_reason)}`
    case 'aborted':
      return 'Aborted by an infrastructure failure, so the game ended without a result'
    default:
      return unreachable(turn)
  }
}

/** Final mix's three dots, bouncing in the Agent's colour; still under reduced motion. */
function Dots({ colour }: Readonly<{ colour: string }>) {
  return (
    <span aria-hidden="true" className="ml-1.5 inline-flex gap-[5px] align-middle">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-[7px] animate-bob rounded-full opacity-50 motion-reduce:animate-none"
          style={{ backgroundColor: colour, animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  )
}

function thought(ply: number, ms: number): string {
  return `Move ${moveNumber(ply)}, thought for ${(ms / 1000).toFixed(1)} s`
}

/** The move number of the Turn at `ply`, as the move list numbers it. */
function moveNumber(ply: number): string {
  return String(Math.ceil(ply / 2))
}
