/**
 * What each Tool does, in plain words for the researcher, in sentence case (research design §33.3). The Model is told something else: the
 * description the API serves, which is part of the experiment (docs/thesis/experiments.md).
 */
const PLAIN_DESCRIPTIONS: ReadonlyMap<string, string> = new Map([
  ['submit_move', 'Plays the move and ends the turn.'],
  ['get_board', 'Shows the position as a diagram.'],
  ['get_legal_moves', 'Lists every legal move, or only those of one piece.'],
  ['get_move_history', 'Lists the moves played so far.'],
  [
    'get_game_state',
    'Tells who is to move, checks, castling rights, repetitions and the material on each side.',
  ],
  ['try_move', 'Shows the position after a move and the possible replies, without playing it.'],
  ['get_square_info', 'Shows which pieces attack and defend one square.'],
  ['write_note', 'Leaves a short note that the agent reads in its next turn.'],
  ['lookup_opening', 'Names the opening and lists its next moves from a published opening book.'],
])

/** What `tool` does in plain words; what the Model is told for a Tool this file does not know. */
export function toolDescription(tool: Readonly<{ name: string; description: string }>): string {
  return PLAIN_DESCRIPTIONS.get(tool.name) ?? tool.description
}
