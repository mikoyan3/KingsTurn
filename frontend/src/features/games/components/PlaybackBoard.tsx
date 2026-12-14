import type { ReactElement } from 'react'
import type { Game } from '../api/game.ts'
import { isTurnComplete, lastShownTurn, type Playback } from '../playback.ts'
import { attemptArrow, type ReplayedMove } from '../replay.ts'
import { agentColour } from '../turnFacts.ts'
import { useReducedMotion } from '@/shared/lib/useReducedMotion.ts'
import { GameBoard, type BoardFrame, type SquarePair } from '@/shared/components/GameBoard.tsx'

/**
 * The board at the playback's point in the Game, for the Game viewer and Home: the position after
 * the last Turn shown, its Move in its Model's colour, and its Illegal move attempts. While a Turn is
 * played, an Illegal move attempt is a red arrow during its own step only.
 */
export function PlaybackBoard({
  game,
  moves,
  playback,
  bestMove = null,
  frame,
}: Readonly<{
  game: Game
  moves: readonly ReplayedMove[]
  playback: Playback
  /** The Referee's best move to draw, or `null` for none. */
  bestMove?: SquarePair | null
  /** Final mix's frame for the screen: the Game viewer's or Home's. */
  frame: BoardFrame
}>): ReactElement {
  const reducedMotion = useReducedMotion()
  const complete = isTurnComplete(playback)
  const { phase } = playback
  const focus = moves[playback.turn]
  const shown = moves[lastShownTurn(playback)]
  const step = phase.kind === 'step' ? focus?.turn.tool_calls[phase.shown - 1] : undefined
  const stepArrow = focus && step ? attemptArrow(focus.turn, step) : null
  return (
    <GameBoard
      fen={shown?.fen ?? game.start_fen}
      lastMove={shown?.lastMove ?? null}
      ghostArrows={complete ? (focus?.ghostArrows ?? []) : stepArrow ? [stepArrow] : []}
      bestMove={bestMove}
      moveMark={
        shown?.lastMove
          ? {
              ...shown.lastMove,
              colour: agentColour(game, shown.turn.color),
              piece: shown.movedPiece,
              captured: shown.captured,
              animate: phase.kind === 'move',
              speed: playback.speed,
            }
          : null
      }
      reducedMotion={reducedMotion}
      frame={frame}
    />
  )
}
