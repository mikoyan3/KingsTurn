import { useState } from 'react'
import type { SquarePair } from '@/shared/components/GameBoard.tsx'
import { useEvaluationSets, type EvaluationSet } from './api/evaluations.ts'
import type { Game } from './api/game.ts'
import { uciSquares } from './replay.ts'

/** What the Game viewer shows of the Referee, and the reader's choices about it. */
export interface RefereeView {
  /** Every Evaluation set of the Game, oldest first; none until the Referee has judged it. */
  readonly sets: readonly EvaluationSet[]
  /** The set shown: the chosen one, else the newest. */
  readonly evaluationSet: EvaluationSet | undefined
  /** No answer about the Evaluation sets has arrived yet. */
  readonly isPending: boolean
  readonly error: Error | null
  readonly retry: () => void
  readonly chooseSet: (id: string) => void
  readonly showBestMove: boolean
  readonly setShowBestMove: (show: boolean) => void
  /** The best move to draw for the Move at `ply`; `null` while switched off or not judged. */
  readonly bestMoveAt: (ply: number | undefined) => SquarePair | null
}

export function useRefereeView(game: Game): RefereeView {
  const evaluationSets = useEvaluationSets(game.id, game.status === 'finished')
  const sets = evaluationSets.data ?? []
  // `null` shows the newest set, so one the worker adds later is shown when it arrives.
  const [chosenSet, setChosenSet] = useState<string | null>(null)
  const evaluationSet = sets.find((candidate) => candidate.id === chosenSet) ?? sets.at(-1)
  // Off by default: the researcher should not read the Game through the Engine (product design §4).
  const [showBestMove, setShowBestMove] = useState(false)
  return {
    sets,
    evaluationSet,
    isPending: evaluationSets.isPending,
    error: evaluationSets.error,
    retry: () => void evaluationSets.refetch(),
    chooseSet: setChosenSet,
    showBestMove,
    setShowBestMove,
    bestMoveAt: (ply) => {
      const judged = evaluationSet?.moves.find((candidate) => candidate.ply === ply)
      return showBestMove && judged ? uciSquares(judged.best_move_uci) : null
    },
  }
}
