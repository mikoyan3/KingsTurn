import type { Game, Turn } from './api/game.ts'

type GameAgent = Game['white_agent']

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
  return `${agentsBy(game, color).agent.name} (${color === 'white' ? 'White' : 'Black'})`
}

/** The real time a Turn's model calls took, in milliseconds. */
export function thinkingMs(turn: Turn): number {
  return turn.model_calls.reduce((total, call) => total + call.latency_ms, 0)
}
