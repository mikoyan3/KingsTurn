/** The pieces of a position, read from its FEN for the position thumbnails (ADR-0014 amendment). */

const FILES = 'abcdefgh'
/** Ranks on a board, and squares in each. */
export const BOARD_SIZE = FILES.length

/** One piece of a position: its FEN letter (`P` White pawn, `k` Black king) and its place. */
export interface PlacedPiece {
  readonly letter: string
  /** Column from the left, 0–7 (a–h). */
  readonly x: number
  /** Row from the top, 0–7 (rank 8–1). */
  readonly y: number
  /** Its square's name (`e4`). */
  readonly square: string
}

const PIECE_LETTER = /^[pnbrqkPNBRQK]$/

/**
 * The pieces of a FEN's placement field, White at the bottom. A field that is not eight ranks of
 * eight squares gives no pieces, so a broken FEN draws an empty board instead of throwing.
 */
export function piecesOf(fen: string): readonly PlacedPiece[] {
  const ranks = (fen.split(' ')[0] ?? '').split('/')
  if (ranks.length !== BOARD_SIZE) return []
  const pieces: PlacedPiece[] = []
  for (const [y, rank] of ranks.entries()) {
    let x = 0
    for (const char of rank) {
      if (/^[1-8]$/.test(char)) x += Number(char)
      else if (PIECE_LETTER.test(char)) {
        pieces.push({ letter: char, x, y, square: `${FILES.charAt(x)}${String(BOARD_SIZE - y)}` })
        x += 1
      } else return []
    }
    if (x !== BOARD_SIZE) return []
  }
  return pieces
}
