import type { Game, Turn } from './api/game.ts'

/** `GPT baseline (White)`: the Agent who plays `color` in `game`. */
export function sideLabel(game: Game, color: string): string {
  return color === 'white' ? `${game.white_agent.name} (White)` : `${game.black_agent.name} (Black)`
}

/** The real time a Turn's model calls took, in milliseconds. */
export function thinkingMs(turn: Turn): number {
  return turn.model_calls.reduce((total, call) => total + call.latency_ms, 0)
}
