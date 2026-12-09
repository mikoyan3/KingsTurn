import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { unreachable } from '@/shared/lib/unreachable.ts'
import type { Game, Turn } from './api/game.ts'

/** One Turn as the Game viewer shows it. */
export interface ReplayedMove {
  readonly turn: Turn
  /** The position after the Turn: after its move, or unchanged when the Turn ended without one. */
  readonly fen: string
  /** The squares of the move the Turn played, or `null` when it played none. */
  readonly lastMove: SquarePair | null
  /**
   * One arrow per Illegal move attempt of the Turn that names a piece and a square on the board
   * before the Turn. An attempt that cannot be placed (unreadable text, no such piece, more than one
   * piece it could mean) has no arrow; it is still listed in the Turn trace.
   */
  readonly ghostArrows: readonly SquarePair[]
}

/** A move drawn on the board, from one square to another (`e2` → `e4`). */
export interface SquarePair {
  readonly from: string
  readonly to: string
}

/** Every Turn of the Game in order, with the position to show for it. */
export function replayGame(game: Game): readonly ReplayedMove[] {
  return game.turns.map((turn) => ({
    turn,
    fen: turn.outcome === 'move' ? positionAfter(turn.fen_before, turn.move_uci) : turn.fen_before,
    lastMove: turn.outcome === 'move' ? uciSquares(turn.move_uci) : null,
    ghostArrows: ghostArrows(turn),
  }))
}

/**
 * The position after playing `uci` from `fen`. A move chess.js refuses (it would throw while
 * rendering) leaves the position as it was before the Turn; the move itself is still in the move
 * list.
 */
function positionAfter(fen: string, uci: string): string {
  try {
    const board = new Chess(fen)
    board.move(uci)
    return board.fen()
  } catch {
    return fen
  }
}

/** `e7e8q` → e7 to e8. */
export function uciSquares(uci: string): SquarePair {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4) }
}

function ghostArrows(turn: Turn): readonly SquarePair[] {
  let board: Chess
  try {
    board = new Chess(turn.fen_before)
  } catch {
    return [] // a FEN chess.js cannot read: the attempts stay in the Turn trace, without arrows
  }
  const color: Color = turn.color === 'white' ? 'w' : 'b'
  return turn.tool_calls
    .filter((call) => call.validity === 'illegal_move')
    .map((call) => submittedMove(call.arguments))
    .map((text) => (text === null ? null : placeAttempt(board, color, text)))
    .filter((arrow): arrow is SquarePair => arrow !== null)
}

/** The `move` argument of a `submit_move` call, or `null` if the arguments are not that shape. */
export function submittedMove(rawArguments: string): string | null {
  try {
    const parsed: unknown = JSON.parse(rawArguments)
    if (typeof parsed === 'object' && parsed !== null && 'move' in parsed) {
      const { move } = parsed
      return typeof move === 'string' ? move.trim() : null
    }
  } catch {
    // Malformed arguments are recorded as such in the trace; they simply get no arrow.
  }
  return null
}

const UCI = /^([a-h][1-8])([a-h][1-8])[qrbn]?$/
const SAN = /^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?[QRBN])?$/
const CASTLING = /^(O-O-O|0-0-0|O-O|0-0)$/
/** A SAN piece letter as chess.js names the piece. */
const PIECE_BY_LETTER: Readonly<Record<string, PieceSymbol>> = {
  K: 'k',
  Q: 'q',
  R: 'r',
  B: 'b',
  N: 'n',
}

/**
 * Where an illegal move text points on `board`, for `color`. UCI names both squares; SAN names
 * the target and a piece type, so the origin is the one piece of that type (narrowed by the SAN's
 * file or rank) that `color` has. Castling goes from the king to its g- or c-file square.
 */
function placeAttempt(board: Chess, color: Color, text: string): SquarePair | null {
  const uci = UCI.exec(text)
  if (uci?.[1] && uci[2]) return { from: uci[1], to: uci[2] }

  const bare = text.replace(/[+#!?]+$/, '')
  const castling = CASTLING.exec(bare)
  if (castling?.[1]) {
    const [king, ...others] = squaresOf(board, color, 'k')
    if (!king || others.length > 0) return null
    return { from: king, to: `${castling[1].length > 3 ? 'c' : 'g'}${king.charAt(1)}` }
  }

  const san = SAN.exec(bare)
  const target = san?.[4]
  if (!san || !target) return null
  const [, pieceLetter, file, rank] = san
  const type = pieceLetter === undefined ? 'p' : PIECE_BY_LETTER[pieceLetter]
  if (type === undefined) return null
  // A pawn move without a capture file stays on the target's file.
  const fromFile = file ?? (type === 'p' ? target.charAt(0) : undefined)
  const candidates = squaresOf(board, color, type).filter(
    (square) =>
      (fromFile === undefined || square.charAt(0) === fromFile) &&
      (rank === undefined || square.charAt(1) === rank),
  )
  const [origin, ...others] = candidates
  return origin && others.length === 0 ? { from: origin, to: target } : null
}

function squaresOf(board: Chess, color: Color, type: PieceSymbol): Square[] {
  return board
    .board()
    .flat()
    .flatMap((piece) =>
      piece && piece.color === color && piece.type === type ? [piece.square] : [],
    )
}

/** `1. e4`, `1… e5`; a Turn without a move shows how it ended (`2… Forfeit`). */
export function moveLabel(turn: Turn): string {
  const number = Math.ceil(turn.ply / 2)
  const prefix = turn.color === 'white' ? `${number}.` : `${number}…`
  return `${prefix} ${turnText(turn)}`
}

function turnText(turn: Turn): string {
  switch (turn.outcome) {
    case 'move':
      return turn.move_san
    case 'forfeit':
      return 'Forfeit'
    case 'aborted':
      return 'Aborted'
    default:
      return unreachable(turn)
  }
}
