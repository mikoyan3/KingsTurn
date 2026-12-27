// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The end of the example game at step 6.0 (design 6.7): the panel shows its moves one after another, and the
// King of the picture wakes when it is over. Both read their times here, so that he never wakes early.
import type { ExampleTurn } from './facts'

type Played = Pick<ExampleTurn, 'game' | 'move'>

/** How long each move takes to appear, and the result after the last one. */
export const REVEAL_SECONDS = 0.7

/** Where the example's own move stands among the moves of the game, counted from 0. */
export function exampleMoveIndex({ game, move }: Played): number {
  return game.moves.findIndex(({ uci }) => uci === move.uci)
}

/** The moves from the example's own to the last, as they are written. */
export function movesToTheEnd(turn: Played): string[] {
  return turn.game.moves.slice(exampleMoveIndex(turn)).map(({ san }) => san)
}

/** When the result stands under the last move, in seconds from the key press: the first move is there at once. */
export function gameOverSeconds(turn: Played): number {
  return movesToTheEnd(turn).length * REVEAL_SECONDS
}
