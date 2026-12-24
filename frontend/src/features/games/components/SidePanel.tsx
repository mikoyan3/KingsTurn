import type { ReactElement } from 'react'
import type { Game } from '../api/game.ts'
import { lastShownTurn, turnBeingPlayed, type Phase, type Playback } from '../playback.ts'
import { turnWords } from '../steps.ts'
import { agentColour, asksForExplanation, thinkingMs, type liveTurn } from '../turnFacts.ts'
import { AgentPanel } from './AgentPanel.tsx'
import { PlayedTurn, ThinkingStatus } from './TurnStatus.tsx'
import type { Side } from '@/shared/lib/side.ts'

/**
 * One side's Agent panel at the playback's point in the Game: the Turn it is thinking about, else
 * its last Turn shown on the board.
 */
export function SidePanel({
  game,
  side,
  playback,
  inProgress,
  className,
}: Readonly<{
  game: Game
  side: Side
  playback: Playback
  /** The Turn in progress, once the playback has caught up with it. */
  inProgress: ReturnType<typeof liveTurn>
  className: string
}>): ReactElement {
  const playing = turnBeingPlayed(playback, game.turns)
  const replayed = playing?.color === side ? playing : undefined
  const current = inProgress?.color === side ? inProgress : undefined
  const shownTurns = game.turns.slice(0, lastShownTurn(playback) + 1)
  const last = shownTurns.findLast((turn) => turn.color === side)
  const nextPly = game.turns.length + 1
  const colour = agentColour(game, side)
  const shown = shownWhilePlayed(playback.phase)
  return (
    <AgentPanel
      game={game}
      side={side}
      thinking={replayed !== undefined || current !== undefined}
      turnPly={replayed?.ply ?? (current ? nextPly : last?.ply)}
      className={className}
    >
      {replayed ? (
        <ThinkingStatus
          ply={replayed.ply}
          colour={colour}
          words={
            shown.showsWords ? turnWords(replayed, asksForExplanation(game, replayed.color)) : []
          }
          toolCalls={replayed.tool_calls.slice(0, shown.stepCount)}
          realMs={shown.showsWords ? thinkingMs(replayed) : undefined}
        />
      ) : current ? (
        <ThinkingStatus ply={nextPly} colour={colour} toolCalls={current.toolCalls} />
      ) : last ? (
        <PlayedTurn game={game} turn={last} />
      ) : (
        <p className="text-sm text-muted-foreground">Waiting for its first turn</p>
      )}
    </AgentPanel>
  )
}

/**
 * What is on screen of a Turn being played: its tool calls one step at a time, then all of them,
 * with the Model's words, for its reason.
 */
function shownWhilePlayed(phase: Phase): Readonly<{ stepCount: number; showsWords: boolean }> {
  switch (phase.kind) {
    case 'step':
      return { stepCount: phase.shown, showsWords: false }
    case 'reason':
      return { stepCount: Number.POSITIVE_INFINITY, showsWords: true }
    case 'thinking':
    case 'move':
    case 'complete':
      return { stepCount: 0, showsWords: false }
  }
}
