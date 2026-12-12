/**
 * The Tools in plain words (spec #207), in the order the Tool server offers them (backend
 * `application/ports/tools.py`). The exact names stay in the API, the Export bundle and the thesis.
 */
const PLAIN_NAMES: ReadonlyMap<string, string> = new Map([
  ['submit_move', 'Play a move'],
  ['get_board', 'See the board'],
  ['get_legal_moves', 'List legal moves'],
  ['get_move_history', 'See past moves'],
  ['get_game_state', 'Read the game state'],
  ['try_move', 'Test a move'],
  ['get_square_info', 'Check a square'],
  ['write_note', 'Leave a note'],
  ['lookup_opening', 'Look up the opening'],
])

/** The one Tool every Harness offers: the call that plays the Move. */
export const SUBMIT_MOVE = 'submit_move'

const ORDER = [...PLAIN_NAMES.keys()]

/** A Tool in plain words; one this file does not know keeps its real name. */
export function toolName(tool: string): string {
  return PLAIN_NAMES.get(tool) ?? tool
}

/** `tools` once each, in the order of the Tool server; unknown ones last, by name. */
export function inToolOrder(tools: Iterable<string>): string[] {
  const place = (tool: string) => {
    const index = ORDER.indexOf(tool)
    return index === -1 ? ORDER.length : index
  }
  return [...new Set(tools)].sort((a, b) => place(a) - place(b) || a.localeCompare(b))
}

/**
 * One Turn's tool calls as a sentence: "Check a square, then test a move 2 times, then play". A
 * legal move ends the Turn, so a submitted move with a call after it was rejected.
 */
export function routineText(calls: readonly string[]): string {
  const steps: { text: string; times: number }[] = []
  calls.forEach((tool, index) => {
    const text = stepText(tool, index === calls.length - 1)
    const last = steps.at(-1)
    if (last?.text === text) last.times += 1
    else steps.push({ text, times: 1 })
  })
  if (steps.length === 0) return 'Answer without a tool call'
  const sentence = steps
    .map(({ text, times }) => (times > 1 ? `${text} ${String(times)} times` : text))
    .join(', then ')
  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}

function stepText(tool: string, isLast: boolean): string {
  if (tool === SUBMIT_MOVE) return isLast ? 'play' : 'have a move rejected'
  const name = PLAIN_NAMES.get(tool)
  return name ? name.charAt(0).toLowerCase() + name.slice(1) : `call ${tool}`
}
