/**
 * The Tools in plain words (spec #207), in the order the Tool server offers them (backend
 * `domain/tools.py`). The exact names stay in the API, the Export bundle and the thesis.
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

/** The Tool set name the API gives a choice of Tools that equals no preset. */
export const CUSTOM_TOOL_SET = 'custom'

const ORDER = [...PLAIN_NAMES.keys()]

/** How many Tools the Tool server offers in all. */
export const TOOL_COUNT = ORDER.length

/** Whether this file has plain words for the Tool. */
export function isKnownTool(tool: string): boolean {
  return PLAIN_NAMES.has(tool)
}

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
 * The Tools a Harness offers, as a short text: the name of its Tool set, or the Tools themselves for
 * a custom choice (ADR-0036).
 */
export function offeredToolsText({
  tool_set,
  tools,
}: Readonly<{ tool_set: string; tools: readonly string[] }>): string {
  return tool_set === CUSTOM_TOOL_SET
    ? `Custom Tools: ${tools.map(toolName).join(', ')}`
    : `Tool set ${tool_set}`
}
