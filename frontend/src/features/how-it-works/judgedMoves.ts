// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The moves of the example game with the referee's judgements (design 6.7), for the panel, the cards and the
// scene's plates. `components/judgement.ts` writes them out as text.
import type { MoveClass } from '@/shared/api/contract.ts'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'
import { nth } from '@/shared/lib/nth.ts'
import type { Evaluation, ExampleTurn } from './facts'

/** One move of the game with its referee's judgement. */
export interface Judged {
  /** The number of the full move it belongs to: 5 for both 5. Nxe5 and 5... Bxd1. */
  number: number
  san: string
  side: string
  judgement: ExampleTurn['referee']['moves'][number]
}

/** Every move of the game, in order, with its judgement. */
export function judgedMoves({ game, referee }: Pick<ExampleTurn, 'game' | 'referee'>): Judged[] {
  return game.moves.map(({ san, side }, index) => ({
    number: Math.floor(index / 2) + 1,
    san,
    side,
    judgement: nth(referee.moves, index),
  }))
}

/** An Evaluation from the mover's side, as it is from White's side (design 6.7). */
export function fromWhiteSide(evaluation: Evaluation, mover: string): Evaluation {
  // The facts name the sides "White" and "Black".
  const sign = mover === 'White' ? 1 : -1
  if ('mate' in evaluation) return { mate: evaluation.mate * sign }
  return { centipawns: evaluation.centipawns * sign }
}

/** What a move cost, from the facts' loss: two decimals, never below 0.00 (design 6.7). */
export function cost(loss: number): string {
  return Math.max(0, loss).toFixed(2)
}

/** The class a judgement names. The facts are typed as text, so an unknown one is refused here. */
export function moveClassOf({ class: name }: Judged['judgement']): MoveClass {
  if (!isMoveClass(name))
    throw new RangeError(
      `The facts name the move class "${name}", expected one of ${Object.keys(MOVE_CLASSES).join(', ')}`,
    )
  return name
}

function isMoveClass(name: string): name is MoveClass {
  return Object.hasOwn(MOVE_CLASSES, name)
}
