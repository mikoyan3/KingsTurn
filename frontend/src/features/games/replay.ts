import { Chess, SQUARES, type Color, type PieceSymbol, type Square } from 'chess.js'
import { z } from 'zod'
import { unreachable } from '@/shared/lib/unreachable.ts'
import type { CapturedPiece, SquarePair } from '@/shared/components/GameBoard.tsx'
import type { Game, ToolCall, Turn } from './api/game.ts'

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
  /**
   * The piece that moved, as react-chessboard names it (`wP`, `bN`), for the ghost left on the
   * square it moved from; `null` when the Turn played no move or the piece cannot be read.
   */
  readonly movedPiece: string | null
  /**
   * The piece the move took and the square it stood on (beside the move's square after en
   * passant), for the board to fade it; `null` when it took nothing or played no move.
   */
  readonly captured: CapturedPiece | null
}

/** Every Turn of the Game in order, with the position to show for it. */
export function replayGame(game: Game): readonly ReplayedMove[] {
  return game.turns.map((turn) => {
    const played = turn.outcome === 'move' ? playMove(turn.fen_before, turn.move_uci) : null
    return {
      turn,
      fen: played?.fen ?? turn.fen_before,
      lastMove: turn.outcome === 'move' ? uciSquares(turn.move_uci) : null,
      ghostArrows: ghostArrows(turn),
      movedPiece:
        turn.outcome === 'move' ? pieceOn(turn.fen_before, turn.move_uci.slice(0, 2)) : null,
      captured: played?.captured ?? null,
    }
  })
}

/** The piece on `square` in `fen`, as react-chessboard names it (`wP`), or `null`. */
function pieceOn(fen: string, square: string): string | null {
  const known = SQUARES.find((candidate) => candidate === square)
  if (known === undefined) return null
  try {
    const piece = new Chess(fen).get(known)
    return piece ? `${piece.color}${piece.type.toUpperCase()}` : null
  } catch {
    return null
  }
}

/**
 * The position after playing `uci` from `fen`, and the piece it took. A move chess.js refuses (it
 * would throw while rendering) gives `null`: the position stays as it was before the Turn; the move
 * itself is still in the move list.
 */
function playMove(
  fen: string,
  uci: string,
): { readonly fen: string; readonly captured: CapturedPiece | null } | null {
  try {
    const board = new Chess(fen)
    const move = board.move(uci)
    const taken = move.captured
    if (taken === undefined) return { fen: board.fen(), captured: null }
    // En passant takes the pawn beside the target square: on the mover's rank, the target's file.
    const square = move.isEnPassant() ? `${move.to.charAt(0)}${move.from.charAt(1)}` : move.to
    const colour = move.color === 'w' ? 'b' : 'w'
    return { fen: board.fen(), captured: { piece: `${colour}${taken.toUpperCase()}`, square } }
  } catch {
    return null
  }
}

/** `e7e8q` → e7 to e8. */
export function uciSquares(uci: string): SquarePair {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4) }
}

function ghostArrows(turn: Turn): readonly SquarePair[] {
  return turn.tool_calls
    .map((call) => attemptArrow(turn, call))
    .filter((arrow): arrow is SquarePair => arrow !== null)
}

/**
 * The red arrow of one tool call of `turn`: where its Illegal move attempt points on the board
 * before the Turn, or `null` for any other call and for an attempt that cannot be placed.
 */
export function attemptArrow(turn: Turn, call: ToolCall): SquarePair | null {
  if (call.validity !== 'illegal_move') return null
  const text = submittedMove(call.arguments)
  if (text === null) return null
  let board: Chess
  try {
    board = new Chess(turn.fen_before)
  } catch {
    return null // a FEN chess.js cannot read: the attempt stays in the Turn trace, without an arrow
  }
  return placeAttempt(board, turn.color === 'white' ? 'w' : 'b', text)
}

/** The `move` argument of a `submit_move` call, or `null` if the arguments are not that shape. */
export function submittedMove(rawArguments: string): string | null {
  return stringArgument(rawArguments, 'move')
}

/** A tool call's arguments: a JSON object. The Model wrote it, so nothing in it is known. */
const zArguments = z.record(z.string(), z.unknown())
const zTextArgument = z.string().trim().min(1)

/**
 * The string argument `name` of a tool call's raw JSON arguments, trimmed; `null` when the
 * arguments are not a JSON object with a non-blank string there. Malformed arguments are recorded
 * as such in the trace; they simply get no arrow and a step without them.
 */
export function stringArgument(rawArguments: string, name: string): string | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawArguments)
  } catch {
    return null
  }
  const value = zArguments.safeParse(parsed).data?.[name]
  return zTextArgument.safeParse(value).data ?? null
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
    const isQueenside = castling[1].length > 'O-O'.length
    return { from: king, to: `${isQueenside ? 'c' : 'g'}${king.charAt(1)}` }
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

/** The move number of the Turn at `ply`: 1 for plies 1 and 2, as the move list numbers them. */
export function moveNumber(ply: number): number {
  return Math.ceil(ply / 2)
}

/** `1. e4`, `1… e5`; a Turn without a move shows how it ended (`2… Forfeit`). */
export function moveLabel(turn: Turn): string {
  return `${movePrefix(turn)} ${turnText(turn)}`
}

/** The move number before a Move: "1." before White's, "1…" before Black's. */
export function movePrefix(turn: Turn): string {
  const number = String(moveNumber(turn.ply))
  return turn.color === 'white' ? `${number}.` : `${number}…`
}

/** The Moves of one move number, White's then Black's, each with its index in the Game. */
export interface MoveRow {
  readonly number: number
  readonly moves: readonly { readonly move: ReplayedMove; readonly index: number }[]
}

/** The Game's Moves grouped by move number, for the drawer's grid (#255). */
export function movesByNumber(moves: readonly ReplayedMove[]): MoveRow[] {
  const rows: { number: number; moves: MoveRow['moves'][number][] }[] = []
  moves.forEach((move, index) => {
    const number = moveNumber(move.turn.ply)
    const last = rows.at(-1)
    if (last?.number === number) last.moves.push({ move, index })
    else rows.push({ number, moves: [{ move, index }] })
  })
  return rows
}

/** The Move in SAN, or what ended the Turn without one: "e4", "Forfeit". */
export function turnText(turn: Turn): string {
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
