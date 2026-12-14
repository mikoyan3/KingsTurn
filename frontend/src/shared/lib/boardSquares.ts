/** Board geometry and timing shared by the Game board and the position thumbnails. */

/**
 * How long a piece slides at 1×, in milliseconds (Final mix's C8): inside the playback's `move`
 * phase at every speed, since both are divided by the speed.
 */
const MOVE_SLIDE_MS = 550

/** How long a piece slides at playback `speed` (1, 2 or 4), in milliseconds. */
export function slideDuration(speed: number): number {
  return MOVE_SLIDE_MS / speed
}

/** Board coordinates of `square`, White at the bottom: a8 is (0, 0), h1 is (7, 7). */
export function squareXY(square: string): [number, number] {
  return [square.charCodeAt(0) - 'a'.charCodeAt(0), 8 - Number(square.charAt(1))]
}

/** One piece of a position: its FEN letter (`P` White pawn, `k` Black king) and its place. */
export interface PlacedPiece {
  readonly letter: string
  /** Column from the left, 0–7 (a–h). */
  readonly x: number
  /** Row from the top, 0–7 (rank 8–1). */
  readonly y: number
}

const PIECE_LETTER = /^[pnbrqkPNBRQK]$/

/**
 * The pieces of a FEN's placement field, White at the bottom. A field that is not eight ranks of
 * eight squares gives no pieces, so a broken FEN draws an empty board instead of throwing.
 */
export function piecesOf(fen: string): readonly PlacedPiece[] {
  const ranks = (fen.split(' ')[0] ?? '').split('/')
  if (ranks.length !== 8) return []
  const pieces: PlacedPiece[] = []
  for (const [y, rank] of ranks.entries()) {
    let x = 0
    for (const char of rank) {
      if (/^[1-8]$/.test(char)) x += Number(char)
      else if (PIECE_LETTER.test(char)) pieces.push({ letter: char, x: x++, y })
      else return []
    }
    if (x !== 8) return []
  }
  return pieces
}
