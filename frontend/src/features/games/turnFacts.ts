import type { GlowLean } from '@/shared/lib/glowLean.ts'
import { formatWords } from '@/shared/lib/format.ts'
import { agentColour as colourAmong } from '@/shared/lib/modelColours.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import type { Game, ToolCall, Turn } from './api/game.ts'
import { agentName, modelShortName } from '@/shared/lib/modelNames.ts'

type GameAgent = Game['white_agent']

/** A side of the board, as a Turn names it in `color`. */
export type Side = 'white' | 'black'

/** The side a Turn's `color` names. */
export function sideOf(color: string): Side {
  return color === 'white' ? 'white' : 'black'
}

/** The colour a side plays, as the screen writes it. */
export function colourName(color: string): 'White' | 'Black' {
  return color === 'white' ? 'White' : 'Black'
}

/**
 * The glow that leans in while the Agent playing `color` thinks (#263, research design §33.22):
 * White's panel is at the left, under the glow at the top left, and Black's at the right, under the
 * one at the bottom right. It goes by the side, not the Model's colour, as any two Models can play.
 * Nobody thinking (`null` or `undefined`) lets both rest.
 */
export function glowToward(color: string | null | undefined): GlowLean {
  if (color === null || color === undefined) return null
  return sideOf(color) === 'white' ? 'start' : 'end'
}

/** The Agent who plays `color` in `game`, and its opponent. */
export function agentsBy(
  game: Game,
  color: string,
): { readonly agent: GameAgent; readonly opponent: GameAgent } {
  return color === 'white'
    ? { agent: game.white_agent, opponent: game.black_agent }
    : { agent: game.black_agent, opponent: game.white_agent }
}

/** `GPT baseline (White)`: the Agent who plays `color` in `game`. */
export function sideLabel(game: Game, color: string): string {
  return `${agentName(agentsBy(game, color).agent)} (${colourName(color)})`
}

/**
 * The side's Model by its short name ("GPT") where space is tight; by its colour when both sides
 * play the same Model, where the short name would not tell them apart.
 */
export function sideShortName(game: Game, color: string): string {
  return colourIfOneModel(game, color) ?? modelShortName(agentsBy(game, color).agent)
}

/**
 * "White" or "Black" when both sides play the same Model, where a Model's name would not tell them
 * apart; `null` when their Models differ and the name can be shown.
 */
export function colourIfOneModel(game: Game, color: string): 'White' | 'Black' | null {
  const { agent, opponent } = agentsBy(game, color)
  if (agent.model !== opponent.model) return null
  return colourName(color)
}

/** Whether the Agent who plays `color` in `game` plays under a Harness version that asks for an
 * Explanation (#222): only then is its reply text an Explanation. */
export function asksForExplanation(game: Game, color: string): boolean {
  return agentsBy(game, color).agent.explanation_sentence_version !== null
}

/** The real time a Turn's model calls took, in milliseconds. */
export function thinkingMs(turn: Turn): number {
  return turn.model_calls.reduce((total, call) => total + call.latency_ms, 0)
}

/**
 * The colour of the Agent who plays `color`: its Model's colour, the lighter tint for the second
 * Agent of the same Model (by id, so it stays the same when the Agents swap sides).
 */
export function agentColour(game: Game, color: string): string {
  const { agent, opponent } = agentsBy(game, color)
  return colourAmong(agent, [opponent])
}

/**
 * The side whose Turn is in progress in a running Game and its tool calls so far, as the API serves
 * them in `turn_in_progress` on every poll (#123); `null` when no Turn can be in progress.
 */
export function liveTurn(
  game: Game,
): { readonly color: Side; readonly toolCalls: readonly ToolCall[] } | null {
  if (game.status !== 'running') return null
  // Turns alternate from the side to move in the start position (the FEN's second field).
  const whiteStarts = game.start_fen.split(' ')[1] !== 'b'
  const whiteToMove = (game.turns.length % 2 === 0) === whiteStarts
  return {
    color: whiteToMove ? 'white' : 'black',
    toolCalls: game.turn_in_progress?.tool_calls ?? [],
  }
}

/** How the Game ended: `Checkmate`, `Forfeit: illegal move limit`, or its status while unended. */
export function ending(game: Game): string {
  switch (game.status) {
    case 'queued':
    case 'running':
      return 'Still being played'
    case 'aborted':
      return 'Aborted (no result)'
    case 'finished':
      return game.termination === 'forfeit'
        ? `Forfeit: ${formatWords(game.forfeit_reason ?? 'unknown')}`
        : capitalised(formatWords(game.termination))
    default:
      return unreachable(game)
  }
}

const capitalised = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1)

/** How the Game stands, in one line: waiting, in progress, or its result and how it ended. */
export function gameState(game: Game): string {
  switch (game.status) {
    case 'queued':
      return 'Waiting for the game to start…'
    case 'running':
      return 'Game in progress'
    case 'aborted':
      return ending(game)
    case 'finished':
      return `${winner(game.result)} ${game.result} · ${ending(game)}`
    default:
      return unreachable(game)
  }
}

/** The side a PGN result says won; `null` for a draw. */
export function winningSide(result: string): Side | null {
  return result === '1-0' ? 'white' : result === '0-1' ? 'black' : null
}

/** Who a PGN result says won, in words. */
function winner(result: string): string {
  const side = winningSide(result)
  return side === null ? 'Draw' : `${colourName(side)} won`
}
