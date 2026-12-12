import type { OfferableTool, ToolSet } from '@/features/harness-versions'

const submitMove = { name: 'submit_move', description: 'Submit your chess move.' }
const getBoard = { name: 'get_board', description: 'The board as a diagram.' }
const getLegalMoves = { name: 'get_legal_moves', description: 'Every legal move.' }
const tryMove = { name: 'try_move', description: 'Try a move without playing it.' }
const scoutSquare = { name: 'scout_square', description: 'Describe one square.' }

/** `GET /api/tools`: some of the real Tools, and one the real backend does not have. */
export const tools: readonly OfferableTool[] = [
  { ...submitMove, always_offered: true },
  ...[getBoard, getLegalMoves, tryMove, scoutSquare].map((tool) => ({
    ...tool,
    always_offered: false,
  })),
]

/** `GET /api/tool-sets`: the fixtures' own presets, and one the real backend does not have. */
export const toolSets: readonly ToolSet[] = [
  { name: 'bare', tools: [submitMove] },
  { name: 'observe', tools: [submitMove, getBoard, getLegalMoves] },
  { name: 'scouting', tools: [submitMove, scoutSquare] },
]
