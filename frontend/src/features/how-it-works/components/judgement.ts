// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { exampleTurn, type Evaluation } from '../facts'
import { fromWhiteSide, judgedMoves, type Judged } from '../judgedMoves.ts'
import { UI } from '../words.ts'

// The referee's judgements of the example game, as the page writes them (design 6.7): the move with
// its number, the Evaluation from White's side. Every value comes from the facts.

/** The minus sign, not the hyphen: "−0.31" (design 6.7). */
const MINUS = '\u2212'

/** A number with its sign and two decimals: "+0.36", "−2.67", "0.00". */
export function signed(value: number): string {
  const text = Math.abs(value).toFixed(2)
  if (text === '0.00') return text
  return `${value < 0 ? MINUS : '+'}${text}`
}

/** Every move of the example game, in order, with its judgement. */
export const JUDGED: readonly Judged[] = judgedMoves(exampleTurn)

/** A move with its number: "5. Nxe5" or "5... Bxd1". */
export function numbered({ number, san, side }: Judged): string {
  return `${String(number)}${side === 'White' ? '.' : '...'} ${san}`
}

/**
 * An Evaluation from the mover's side, written from White's side (design 6.7): "+0.36",
 * "mate in 2", with "−" when Black stands better.
 */
export function fromWhite(evaluation: Evaluation, mover: string): string {
  const seen = fromWhiteSide(evaluation, mover)
  if ('mate' in seen) {
    const text = UI.carries.mateIn(Math.abs(seen.mate))
    return seen.mate < 0 ? `${MINUS}${text}` : text
  }
  return signed(seen.centipawns / 100)
}

/** The second best move and its Evaluation from White's side, or "none" (design 7.3). */
export function secondBest({ side, judgement }: Judged): string {
  const { second, secondEvaluation } = judgement
  if (second === null || secondEvaluation === null) return UI.carries.none
  return `${second} (${fromWhite(secondEvaluation, side)})`
}
