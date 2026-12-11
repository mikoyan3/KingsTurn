import { useId, type ReactElement } from 'react'
import { formatWords } from '@/shared/lib/format.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import type { Game, ToolCall, Turn } from '../api/game.ts'
import { toolCallSummary } from '../toolCalls.ts'
import { sideLabel, thinkingMs } from '../turnFacts.ts'

/**
 * An Agent thinking: the Turn being replayed, or the Turn in progress once the viewer has caught
 * up with a live Game. Lists the tool calls shown so far and, for a stored Turn, the real thinking
 * time, so a slowed playback is not mistaken for a slow Model.
 */
export function ThinkingStatus({
  who,
  toolCalls,
  realMs,
}: Readonly<{ who: string; toolCalls: readonly ToolCall[]; realMs?: number }>): ReactElement {
  const labelId = useId()
  return (
    <div role="status" aria-labelledby={labelId} className="text-sm text-muted-foreground">
      <p id={labelId}>{who} is thinking…</p>
      {realMs !== undefined && <p>Real thinking time: {formatSeconds(realMs)}.</p>}
      {toolCalls.length > 0 && (
        // Not announced step by step (every 112 ms at 4×): the status announces who is thinking.
        <ol aria-label="Tool calls so far" aria-live="off" className="mt-1 list-decimal pl-5">
          {toolCalls.map((call) => (
            <li key={call.sequence}>{toolCallSummary(call)}</li>
          ))}
        </ol>
      )}
    </div>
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
