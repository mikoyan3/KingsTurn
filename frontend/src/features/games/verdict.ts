import type { EvaluationSet } from './api/evaluations.ts'
import type { Side } from './turnFacts.ts'

/** A gap in Accuracy under this many points is "evenly matched" (product design §11). */
const EVEN_GAP = 2
/** The Inaccuracy threshold: a smaller loss of Winning chances is no turning point. */
const TURNING_POINT_LOSS = 0.1

/** Who played better by Accuracy; `unjudged` names the side that has no judged Move to compare. */
export type PlayComparison =
  | { readonly kind: 'better'; readonly side: Side }
  | { readonly kind: 'even' }
  | { readonly kind: 'unjudged'; readonly side: Side | 'both' }

export function comparePlay({ white, black }: EvaluationSet['totals']): PlayComparison {
  if (white.accuracy === null) {
    return { kind: 'unjudged', side: black.accuracy === null ? 'both' : 'white' }
  }
  if (black.accuracy === null) return { kind: 'unjudged', side: 'black' }
  const gap = white.accuracy - black.accuracy
  if (Math.abs(gap) < EVEN_GAP) return { kind: 'even' }
  return { kind: 'better', side: gap > 0 ? 'white' : 'black' }
}

export type JudgedMove = EvaluationSet['moves'][number]

/**
 * The Move that lost its own side the most Winning chances (the first of equals), or `null` when no
 * Move lost as much as an Inaccuracy does.
 */
export function turningPoint(evaluationSet: EvaluationSet): JudgedMove | null {
  return evaluationSet.moves.reduce<JudgedMove | null>(
    (worst, move) =>
      move.loss >= TURNING_POINT_LOSS && move.loss > (worst?.loss ?? 0) ? move : worst,
    null,
  )
}
