import { useId, type ReactElement } from 'react'
import { formatWords } from '@/shared/lib/format.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import type { Game, ToolCall, Turn } from '../api/game.ts'
import { turnWords, type Words } from '../steps.ts'
import { asksForExplanation, sideLabel, thinkingMs } from '../turnFacts.ts'
import { HowItDecided } from './HowItDecided.tsx'

/**
 * An Agent thinking: the Turn being replayed, or the Turn in progress once the viewer has caught
 * up with a live Game. Shows the steps so far, the Model's words once the playback reaches them,
 * and, for a stored Turn, the real thinking time, so a slowed playback is not mistaken for a slow
 * Model.
 */
export function ThinkingStatus({
  who,
  words = [],
  toolCalls,
  realMs,
}: Readonly<{
  who: string
  words?: readonly Words[]
  toolCalls: readonly ToolCall[]
  realMs?: number
}>): ReactElement {
  const labelId = useId()
  return (
    <div
      role="status"
      aria-labelledby={labelId}
      className="flex flex-col gap-2 text-sm text-muted-foreground"
    >
      <div>
        <p id={labelId}>{who} is thinking…</p>
        {realMs !== undefined && <p>Real thinking time: {formatSeconds(realMs)}.</p>}
      </div>
      <HowItDecided words={words} toolCalls={toolCalls} />
    </div>
  )
}

/** How a complete Turn was decided: the Model's words, then its steps. Nothing when it has neither. */
export function TurnDecision({
  game,
  turn,
}: Readonly<{ game: Game; turn: Turn }>): ReactElement | null {
  const words = turnWords(turn, asksForExplanation(game, turn.color))
  if (words.length === 0 && turn.tool_calls.length === 0) return null
  return (
    <section aria-label={`How ${sideLabel(game, turn.color)} decided`}>
      <HowItDecided words={words} toolCalls={turn.tool_calls} />
    </section>
  )
}

/** How a complete Turn ended, in one plain sentence: its Move, or why there was none. */
export function TurnStatement({ game, turn }: Readonly<{ game: Game; turn: Turn }>): ReactElement {
  const who = sideLabel(game, turn.color)
  const thought = `after thinking for ${formatSeconds(thinkingMs(turn))}`
  let text: string
  switch (turn.outcome) {
    case 'move':
      text = `${who} played ${turn.move_san} ${thought}.`
      break
    case 'forfeit':
      text = `${who} forfeited the Game (${formatWords(turn.forfeit_reason)}) ${thought}.`
      break
    case 'aborted':
      text = `${who}’s Turn was aborted by an infrastructure failure, so the Game ended without a result.`
      break
    default:
      return unreachable(turn)
  }
  return <p className="text-sm">{text}</p>
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`
}
