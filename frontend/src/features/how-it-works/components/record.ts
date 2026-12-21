import { exampleTurn } from '../facts'

// What the record of the example turn counts (design 6.6, step 5.4), worked out from its tool calls.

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
