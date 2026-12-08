import { useQuery } from '@tanstack/react-query'
import { getJson } from '@/shared/api/client.ts'

/**
 * Response of `GET /api/games/{id}` (backend `adapters/http/games.py`). Only the fields the UI uses
 * are typed. Money arrives as a decimal string and is only converted for display.
 */
export type GameStatus = 'queued' | 'running' | 'finished' | 'aborted'

export interface ModelCall {
  sequence: number
  raw_request: string
  raw_response: string
  input_tokens: number
  output_tokens: number
  reasoning_tokens: number
  latency_ms: number
  retries: number
  finish_reason: string | null
  cost_usd: string | null
}

export interface ToolCall {
  sequence: number
  model_call_sequence: number
  call_id: string
  name: string
  /** The model's raw argument text, normally JSON such as `{"move": "e4"}`. */
  arguments: string
  result: string
  validity: 'valid' | 'illegal_move' | 'malformed' | 'skipped'
  illegal_move_kind: string | null
}

export interface InfrastructureEvent {
  sequence: number
  model_call_sequence: number | null
  kind: string
  message: string
  latency_ms: number
  raw_request: string | null
  raw_response: string | null
}

export interface Turn {
  ply: number
  color: 'white' | 'black'
  agent_id: string
  fen_before: string
  turn_message: string
  /** The Note shown at the end of this Turn message, left by the same Agent's previous Turn (#23). */
  note_received: string | null
  /** The Note this Turn left for the Agent's next Turn, after any truncation; `null` if none. */
  note_written: string | null
  /** Whether `note_written` was cut to the Note length; `null` when this Turn wrote no Note. */
  note_truncated: boolean | null
  outcome: 'move' | 'forfeit' | 'aborted'
  move_uci: string | null
  move_san: string | null
  forfeit_reason: string | null
  model_call_count: number
  illegal_move_attempts: number
  malformed_tool_calls: number
  input_tokens: number
  output_tokens: number
  reasoning_tokens: number
  cost_usd: string | null
  model_calls: ModelCall[]
  tool_calls: ToolCall[]
  infrastructure_events: InfrastructureEvent[]
}

/**
 * The Turn being played in a running Game, as far as it has got (#123): who plays it, how many
 * model calls it has made and its tool calls so far. `null` before a Turn's first model call and
 * once the Game is over; the finished Turn then appears in `turns` with its full trace.
 */
export interface TurnInProgress {
  ply: number
  color: 'white' | 'black'
  agent_id: string
  model_call_count: number
  tool_calls: ToolCall[]
}

export interface GameAgent {
  id: string
  name: string
  model: string
}

export interface Game {
  id: string
  experiment_id: string
  white_agent: GameAgent
  black_agent: GameAgent
  start_fen: string
  status: GameStatus
  result: string | null
  termination: string | null
  forfeit_reason: string | null
  pgn: string | null
  started_at: string
  finished_at: string | null
  cost_usd: string | null
  turns: Turn[]
  turn_in_progress: TurnInProgress | null
}

/** How often an unfinished Game is re-fetched (product design §3: every 2–3 s). */
export const GAME_POLL_INTERVAL_MS = 2500

/** Whether a Game can still change: queued or running. */
export function isGameLive(status: GameStatus): boolean {
  return status === 'queued' || status === 'running'
}

export function fetchGame(gameId: string, signal?: AbortSignal): Promise<Game> {
  return getJson<Game>(`/api/games/${encodeURIComponent(gameId)}`, signal)
}

/**
 * One Game with every Turn's trace. Re-fetched every {@link GAME_POLL_INTERVAL_MS} while it is
 * queued or running (and while its first response is still awaited). Polling stops for good once
 * it has finished or been aborted, and when it could not be loaded at all (a wrong id): an endless
 * poll would keep the scale-to-zero API awake. A failed poll of a loaded Game is retried.
 */
export function useGame(gameId: string) {
  return useQuery({
    queryKey: ['games', gameId],
    queryFn: ({ signal }) => fetchGame(gameId, signal),
    refetchInterval: ({ state }) => {
      if (state.data) return isGameLive(state.data.status) ? GAME_POLL_INTERVAL_MS : false
      return state.status === 'error' ? false : GAME_POLL_INTERVAL_MS
    },
  })
}
