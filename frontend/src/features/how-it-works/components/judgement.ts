// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { exampleTurn, type Evaluation } from '../facts'
import { UI } from '../words.ts'
import { nth } from '@/shared/lib/nth.ts'

// The referee's judgements of the example game, as the page writes them (design 6.7): the move with
// its number, the Evaluation from White's side, the cost. Every value comes from the facts.

/** The minus sign, not the hyphen: "−0.31" (design 6.7). */
const MINUS = '\u2212'

/** A number with its sign and two decimals: "+0.36", "−2.67", "0.00". */
export function signed(value: number): string {
  const text = Math.abs(value).toFixed(2)
  if (text === '0.00') return text
  return `${value < 0 ? MINUS : '+'}${text}`
}

/** One move of the game with its referee's judgement. */
export interface Judged {
  /** "5. Nxe5" or "5... Bxd1". */
  label: string
  side: string
  judgement: (typeof exampleTurn.referee.moves)[number]
}

/** Every move of the example game, in order, with its judgement. */
export const JUDGED: readonly Judged[] = exampleTurn.game.moves.map((move, index) => ({
  label: `${String(Math.floor(index / 2) + 1)}${index % 2 === 0 ? '.' : '...'} ${move.san}`,
  side: move.side,
  judgement: nth(exampleTurn.referee.moves, index),
}))

/**
 * An Evaluation from the mover's side, written from White's side (design 6.7): "+0.36",
 * "mate in 2", with "−" when Black stands better.
 */
export function fromWhite(evaluation: Evaluation, mover: string): string {
  // The facts name the sides "White" and "Black".
  const sign = mover === 'White' ? 1 : -1
  if ('mate' in evaluation) {
    const mate = evaluation.mate * sign
    const text = UI.carries.mateIn(Math.abs(mate))
    return mate < 0 ? `${MINUS}${text}` : text
  }
  return signed((evaluation.centipawns * sign) / 100)
}

/** What a move cost, from the facts' loss: two decimals, never below 0.00 (design 6.7). */
export function cost(loss: number): string {
  return Math.max(0, loss).toFixed(2)
}

/** The second best move and its Evaluation from White's side, or "none" (design 7.3). */
export function secondBest({ side, judgement }: Judged): string {
  const { second, secondEvaluation } = judgement
  if (second === null || secondEvaluation === null) return UI.carries.none
  return `${second} (${fromWhite(secondEvaluation, side)})`
}
