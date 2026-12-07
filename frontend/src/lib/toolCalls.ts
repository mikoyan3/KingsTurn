import type { ToolCall } from '@/api/games.ts'
import { submittedMove } from '@/lib/replay.ts'

const VALIDITY: Record<ToolCall['validity'], string> = {
  valid: 'Valid',
  illegal_move: 'Illegal move',
  malformed: 'Malformed',
  skipped: 'Skipped',
}

/** One line naming a tool call: its Tool, the move it submitted, its validity and Illegal move kind. */
export function toolCallSummary(call: ToolCall): string {
  const move = call.name === 'submit_move' ? submittedMove(call.arguments) : null
  const kind = call.illegal_move_kind ? ` (${call.illegal_move_kind.replaceAll('_', ' ')})` : ''
  return `${call.name}${move ? ` ${move}` : ''} · ${VALIDITY[call.validity]}${kind}`
}
