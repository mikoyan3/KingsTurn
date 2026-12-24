// What the API sends, so typed by the contract's response types, not by the viewer's parsed ones.
import type {
  GameResponse as Game,
  InfrastructureEventResponse as InfrastructureEvent,
  ModelCallResponse as ModelCall,
  ToolCallResponse as ToolCall,
  TurnResponse as Turn,
} from '@/shared/api/contract.ts'
import { nth } from '@/shared/lib/nth.ts'

/**
 * A recorded Game, shaped like `GET /api/games/{id}`: 1. e4 e5 2. Nf3, then Black forfeits by
 * exceeding the Illegal move limit. FENs are python-chess's (en passant square only when legal).
 *
 * - Ply 1 (White): `Ke3` is rejected (SAN; the king cannot move there), then `e4` is played.
 * - Ply 2 (Black): `e7e4` is rejected (UCI), then `e5` is played.
 * - Ply 3 (White): `Nf3`, no attempts.
 * - Ply 4 (Black): `Qxf2` (the queen cannot move there) and `zz` (unreadable) are rejected; Forfeit.
 */

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
export const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
export const AFTER_NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2'

/** The recorded Game's Agents; `GET /api/experiments` (`experiments.ts`) serves them too. */
export const WHITE = {
  id: '00000000-0000-4000-8000-00000000c001',
  name: 'GPT baseline',
  model: 'gpt-test',
  model_display_name: null,
  model_short_name: null,
}
export const BLACK = {
  id: '00000000-0000-4000-8000-00000000c002',
  name: 'Claude baseline',
  model: 'claude-test',
  model_display_name: null,
  model_short_name: null,
}

/** The recorded Game's Experiment (`experiments.ts`). IDs are UUIDs, as the API contract says. */
export const EXPERIMENT_ID = '00000000-0000-4000-8000-00000000b001'

function modelCall(sequence: number, overrides: Partial<ModelCall> = {}): ModelCall {
  return {
    sequence,
    raw_request: `{"request": ${sequence}}`,
    raw_response: `{"response": ${sequence}}`,
    input_tokens: 1200,
    output_tokens: 80,
    reasoning_tokens: 40,
    latency_ms: 900,
    retries: 0,
    finish_reason: 'tool_calls',
    nul_replaced: false,
    cost_usd: '0.00125',
    price_table_version: '2026-12-01',
    reply_text: null,
    reasoning_text: null,
    ...overrides,
  }
}

/** A valid tool call of model call `sequence`; `fields` say what differs. */
export function toolCall(
  fields: Partial<ToolCall> & Pick<ToolCall, 'sequence' | 'name' | 'result'>,
): ToolCall {
  return {
    model_call_sequence: fields.sequence,
    call_id: `call-${fields.sequence}`,
    arguments: '{}',
    validity: 'valid',
    nul_replaced: false,
    illegal_move_kind: null,
    notation_mismatch: null,
    ...fields,
  }
}

/** An Infrastructure event; `fields` say what failed. */
export function infrastructureEvent(
  fields: Partial<InfrastructureEvent> &
    Pick<InfrastructureEvent, 'sequence' | 'model_call_sequence' | 'kind' | 'message'>,
): InfrastructureEvent {
  return {
    status_code: null,
    retry_after_seconds: null,
    latency_ms: 300,
    possibly_billed: false,
    raw_request: null,
    raw_response: null,
    nul_replaced: false,
    ...fields,
  }
}

function submit(
  sequence: number,
  move: string,
  result: string,
  illegalKind: string | null = null,
): ToolCall {
  return {
    sequence,
    model_call_sequence: sequence,
    call_id: `call-${sequence}`,
    name: 'submit_move',
    arguments: JSON.stringify({ move }),
    result,
    validity: illegalKind ? 'illegal_move' : 'valid',
    nul_replaced: false,
    illegal_move_kind: illegalKind,
    notation_mismatch: illegalKind ? null : false,
  }
}

function turn(fields: Partial<Turn> & Pick<Turn, 'ply' | 'color' | 'fen_before'>): Turn {
  return {
    agent_id: fields.color === 'white' ? WHITE.id : BLACK.id,
    turn_message: `Position: ${fields.fen_before}. Submit your move.`,
    note_received: null,
    note_written: null,
    note_truncated: null,
    outcome: 'move',
    move_uci: null,
    move_san: null,
    forfeit_reason: null,
    model_call_count: 1,
    illegal_move_attempts: 0,
    malformed_tool_calls: 0,
    input_tokens: 1200,
    output_tokens: 80,
    reasoning_tokens: 40,
    cost_usd: '0.00125',
    model_calls: [modelCall(1)],
    tool_calls: [],
    infrastructure_events: [],
    ...fields,
  }
}

export const recordedGame: Game = {
  id: '00000000-0000-4000-8000-00000000a001',
  experiment_id: EXPERIMENT_ID,
  white_agent: { ...WHITE, explanation_sentence_version: null },
  black_agent: { ...BLACK, explanation_sentence_version: null },
  start_fen: START_FEN,
  status: 'finished',
  result: '1-0',
  termination: 'forfeit',
  forfeit_reason: 'illegal_move_limit',
  pgn: '1. e4 e5 2. Nf3 1-0',
  started_at: '2026-12-03T10:15:00Z',
  finished_at: '2026-12-03T10:17:00Z',
  cost_usd: '0.00875',
  seed: 1234,
  price_table_versions: ['2026-12-01'],
  turn_in_progress: null,
  turns: [
    turn({
      ply: 1,
      color: 'white',
      fen_before: START_FEN,
      move_uci: 'e2e4',
      move_san: 'e4',
      model_call_count: 2,
      illegal_move_attempts: 1,
      input_tokens: 2400,
      output_tokens: 160,
      reasoning_tokens: 80,
      cost_usd: '0.0025',
      model_calls: [modelCall(1), modelCall(2, { latency_ms: 1100 })],
      tool_calls: [
        submit(1, 'Ke3', 'Illegal move: the king cannot move there.', 'piece_cannot_move_there'),
        submit(2, 'e4', 'Move accepted: e4.'),
      ],
    }),
    turn({
      ply: 2,
      color: 'black',
      fen_before: AFTER_E4,
      move_uci: 'e7e5',
      move_san: 'e5',
      model_call_count: 2,
      illegal_move_attempts: 1,
      cost_usd: '0.0025',
      model_calls: [modelCall(1), modelCall(2)],
      tool_calls: [
        submit(1, 'e7e4', 'Illegal move: the pawn cannot move there.', 'piece_cannot_move_there'),
        submit(2, 'e5', 'Move accepted: e5.'),
      ],
    }),
    turn({
      ply: 3,
      color: 'white',
      fen_before: AFTER_E5,
      move_uci: 'g1f3',
      move_san: 'Nf3',
      tool_calls: [submit(1, 'Nf3', 'Move accepted: Nf3.')],
    }),
    turn({
      ply: 4,
      color: 'black',
      fen_before: AFTER_NF3,
      outcome: 'forfeit',
      forfeit_reason: 'illegal_move_limit',
      model_call_count: 2,
      illegal_move_attempts: 2,
      cost_usd: '0.0025',
      model_calls: [modelCall(1), modelCall(2)],
      tool_calls: [
        submit(1, 'Qxf2', 'Illegal move: the queen cannot move there.', 'piece_cannot_move_there'),
        submit(2, 'zz', 'Illegal move: unreadable.', 'unreadable'),
      ],
    }),
  ],
}

/** The Note White leaves on ply 1 (already cut to 500 characters by the API) and is shown on ply 3. */
export const WHITE_NOTE = 'Plan: develop the kingside knight, then castle.'

/**
 * The recorded Game played under a `+memory` Tool set (#136): White writes a Note on ply 1, which
 * the API cut to its limit, and receives it at the end of its Turn message on ply 3.
 */
export const gameWithNotes: Game = {
  ...recordedGame,
  id: '00000000-0000-4000-8000-00000000a002',
  turns: recordedGame.turns.map((played) => {
    if (played.ply === 1) return { ...played, note_written: WHITE_NOTE, note_truncated: true }
    if (played.ply === 3) {
      return {
        ...played,
        note_received: WHITE_NOTE,
        turn_message: `${played.turn_message}\n\nYour note from your previous turn:\n${WHITE_NOTE}`,
      }
    }
    return played
  }),
}

/** Turn `index` (0-based) of the recorded Game; throws rather than return `undefined`. */
/** `game` as it looks while it is played, after its first `turns` Turns. */
export function runningAfter(turns: number, game: Game = recordedGame): Game {
  return {
    ...game,
    status: 'running',
    result: null,
    termination: null,
    forfeit_reason: null,
    pgn: null,
    finished_at: null,
    cost_usd: null,
    turns: game.turns.slice(0, turns),
  }
}

export function recordedTurn(index: number): Turn {
  return nth(recordedGame.turns, index)
}
