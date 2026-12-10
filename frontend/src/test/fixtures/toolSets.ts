import type { ToolSet } from '@/features/harness-versions'

const submitMove = { name: 'submit_move', description: 'Submit your chess move.' }

/** `GET /api/tool-sets`: the fixtures' own Tool set, and one the real backend does not have. */
export const toolSets: readonly ToolSet[] = [
  { name: 'bare', tools: [submitMove] },
  {
    name: 'scouting',
    tools: [submitMove, { name: 'scout_square', description: 'Describe one square.' }],
  },
]
