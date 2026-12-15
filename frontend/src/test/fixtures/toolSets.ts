import type { OfferableTool, ToolSet } from '@/features/harness-versions'

const submitMove = { name: 'submit_move', description: 'Submit your chess move.' }
const getBoard = { name: 'get_board', description: 'The board as a diagram.' }
const getLegalMoves = { name: 'get_legal_moves', description: 'Every legal move.' }
const tryMove = { name: 'try_move', description: 'Try a move without playing it.' }
const writeNote = { name: 'write_note', description: 'Write a note for your next turn.' }
const scoutSquare = { name: 'scout_square', description: 'Describe one square.' }

/** `GET /api/tools`: some of the real Tools, and one the real backend does not have. */
export const tools: readonly OfferableTool[] = [
  { ...submitMove, always_offered: true },
  ...[getBoard, getLegalMoves, tryMove, writeNote, scoutSquare].map((tool) => ({
    ...tool,
    always_offered: false,
  })),
]

const observe = [submitMove, getBoard, getLegalMoves]
const calculate = [...observe, tryMove]

/**
 * `GET /api/tool-sets`: the fixtures' own ladder of three base sets, some of them with the memory
 * layer (ADR-0036), and one preset the real backend does not have.
 */
export const toolSets: readonly ToolSet[] = [
  { name: 'bare', tools: [submitMove] },
  { name: 'observe', tools: observe },
  { name: 'calculate', tools: calculate },
  { name: 'bare+memory', tools: [submitMove, writeNote] },
  { name: 'calculate+memory', tools: [...calculate, writeNote] },
  { name: 'scouting', tools: [submitMove, scoutSquare] },
]
