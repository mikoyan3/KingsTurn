// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// What the page works out from the example turn's tool calls (design 6.6, steps 5.0 to 5.4), for the
// panel, the cards and the scene's plates.
import { nth } from '@/shared/lib/nth.ts'
import type { ExampleTurn } from './facts'

type Calls = Pick<ExampleTurn, 'toolCalls'>

/** The call that submitted the move: the turn's last. */
export function submittedCall({ toolCalls }: Calls): ExampleTurn['toolCalls'][number] {
  return nth(toolCalls, toolCalls.length - 1)
}

/** The moves submitted that the rules refused: every `submit_move` but the accepted one. */
export function illegalTries({ toolCalls, move }: Calls & Pick<ExampleTurn, 'move'>): number {
  return toolCalls.filter(({ name, result }) => name === 'submit_move' && result !== move.result)
    .length
}

/** The requests that could not be read. */
export function unreadableRequests({ toolCalls }: Calls): number {
  return toolCalls.filter(({ valid }) => !valid).length
}
