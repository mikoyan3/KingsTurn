import { formatWords } from '@/shared/lib/format.ts'
import type { ToolCall } from './api/game.ts'
import { submittedMove } from './replay.ts'

/**
 * The Tool that plays a move (backend `application/ports/tools.py`, `SUBMIT_MOVE`). Its `move`
 * argument is shown with the call.
 */
const SUBMIT_MOVE = 'submit_move'

const VALIDITY: Record<ToolCall['validity'], string> = {
  valid: 'Valid',
  illegal_move: 'Illegal move',
  malformed: 'Malformed',
  skipped: 'Skipped',
}

/** One line naming a tool call: its Tool, the move it submitted, its validity and Illegal move kind. */
export function toolCallSummary(call: ToolCall): string {
  const move = call.name === SUBMIT_MOVE ? submittedMove(call.arguments) : null
  const kind = call.illegal_move_kind ? ` (${formatWords(call.illegal_move_kind)})` : ''
  return `${call.name}${move ? ` ${move}` : ''} · ${VALIDITY[call.validity]}${kind}`
}
