// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The position of the example turn as text (design 6.1, 6.2), for the panel and for the scene's plates.
import type { ExampleTurn } from './facts'

/** Numbered moves, one full move per line: "1. e4 e5". `moves` starts with White's move `from`. */
export function moveLines(moves: readonly string[], from = 1): string[] {
  const lines: string[] = []
  for (let index = 0; index < moves.length; index += 2) {
    lines.push(`${String(from + index / 2)}. ${moves.slice(index, index + 2).join(' ')}`)
  }
  return lines
}

/** A piece of the turn message: the template's own words, or what fills one of its blanks. */
export interface MessagePart {
  text: string
  isBlank: boolean
}

/** The turn message, cut where the blanks of its template are. */
export function messageParts(position: ExampleTurn['position']): MessagePart[] {
  const values: Readonly<Record<string, string>> = {
    fen: position.fen,
    side_to_move: position.sideToMove,
    move_number: String(position.moveNumber),
    opponent_last_move: position.opponentLastMove,
  }
  return position.template
    .split(/(\{\w+\})/)
    .filter((part) => part !== '')
    .map((part) => {
      const value = values[part.slice(1, -1)]
      return value === undefined ? { text: part, isBlank: false } : { text: value, isBlank: true }
    })
}
