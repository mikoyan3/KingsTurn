// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { exampleTurn, type ExampleTurn } from '../facts'
import { nth } from '@/shared/lib/nth.ts'

// What the page works out from the example turn's tool calls (design 6.6, steps 5.0 to 5.4).

/** The call that submitted the move: the turn's last. */
export function submittedCall(): ExampleTurn['toolCalls'][number] {
  return nth(exampleTurn.toolCalls, exampleTurn.toolCalls.length - 1)
}

/** The moves submitted that the rules refused: every `submit_move` but the accepted one. */
export function illegalTries(): number {
  return exampleTurn.toolCalls.filter(
    ({ name, result }) => name === 'submit_move' && result !== exampleTurn.move.result,
  ).length
}

/** The requests that could not be read. */
export function unreadableRequests(): number {
  return exampleTurn.toolCalls.filter(({ valid }) => !valid).length
}
