import { z } from 'zod'
import {
  zGameResponse,
  zGameStatus,
  zTurnOutcome,
  zTurnResponse,
  type InfrastructureEventResponse,
  type ModelCallResponse,
  type ToolCallResponse,
  type TurnOutcome,
} from '@/shared/api/contract.ts'

/**
 * A Game as the viewer reads it from `GET /api/games/{id}` (backend `adapters/http/games.py`). The
 * response is parsed with the generated API contract's schemas (ADR-0030), reshaped here into
 * unions so that a state the backend never produces cannot be written down (CODING_STANDARDS
 * TS-5): a Turn's move exists only for a Move, its Forfeit reason only for a Forfeit, and a Game's
 * result only once it has finished. A response that breaks one of these rules is a contract error,
 * not a screen that guesses. Money arrives as a decimal string and is only converted for display.
 */

const turnShape = zTurnResponse.shape
/** What every Turn has, whatever its outcome. */
const turnFields = zTurnResponse.omit({
  outcome: true,
  move_uci: true,
  move_san: true,
  forfeit_reason: true,
})

/** One schema per Turn outcome; keyed by the contract's outcomes, so a new one fails the type check. */
const TURN_BY_OUTCOME = {
  move: turnFields.extend({
    outcome: z.literal(zTurnOutcome.enum.move),
    move_uci: turnShape.move_uci.unwrap(),
    move_san: turnShape.move_san.unwrap(),
  }),
  forfeit: turnFields.extend({
    outcome: z.literal(zTurnOutcome.enum.forfeit),
    forfeit_reason: turnShape.forfeit_reason.unwrap(),
  }),
  aborted: turnFields.extend({ outcome: z.literal(zTurnOutcome.enum.aborted) }),
} satisfies Record<TurnOutcome, z.ZodObject>

const zTurn = z.discriminatedUnion('outcome', [
  TURN_BY_OUTCOME.move,
  TURN_BY_OUTCOME.forfeit,
  TURN_BY_OUTCOME.aborted,
])

const gameShape = zGameResponse.shape
/** What every Game has, whatever its status. */
const gameFields = zGameResponse
  .omit({
    status: true,
    result: true,
    termination: true,
    forfeit_reason: true,
    finished_at: true,
    turn_in_progress: true,
  })
  .extend({ turns: z.array(zTurn).readonly() })

const zGameByStatus = z.discriminatedUnion('status', [
  // Queued or running: no result yet, and possibly a Turn under way (#123).
  gameFields.extend({
    status: zGameStatus.extract(['queued', 'running']),
    turn_in_progress: gameShape.turn_in_progress,
  }),
  // Decided: a result and why it ended; the Forfeit reason when a Forfeit decided it.
  gameFields.extend({
    status: z.literal(zGameStatus.enum.finished),
    result: gameShape.result.unwrap(),
    termination: gameShape.termination.unwrap(),
    forfeit_reason: gameShape.forfeit_reason,
    finished_at: gameShape.finished_at.unwrap(),
  }),
  // Ended without a result by an infrastructure failure (ADR-0016).
  gameFields.extend({
    status: z.literal(zGameStatus.enum.aborted),
    finished_at: gameShape.finished_at,
  }),
])

/**
 * `GET /api/games/{id}`: checked against the generated schema first, so a broken field is named as
 * the contract names it, then narrowed to the variant its status says it is. (Not a `.pipe`: the
 * variants take less than the generated schema gives, which `.pipe`'s types refuse.)
 */
export const zGame = zGameResponse.transform((game, context) => {
  const narrowed = zGameByStatus.safeParse(game)
  if (narrowed.success) return narrowed.data
  for (const { message, path } of narrowed.error.issues) {
    context.addIssue({ code: 'custom', message, path })
  }
  return z.NEVER
})

export type Game = z.infer<typeof zGame>
/**
 * A Game that can still change: queued or running. Its `turn_in_progress` is the Turn being
 * played, as far as it has got (#123): `null` before a Turn's first model call.
 */
export type LiveGame = Extract<Game, { status: 'queued' | 'running' }>
/** One Turn: a Move, a Forfeit or an aborted Turn, each with only its own fields. */
export type Turn = z.infer<typeof zTurn>
export type ModelCall = ModelCallResponse
export type ToolCall = ToolCallResponse
export type InfrastructureEvent = InfrastructureEventResponse

/** Whether a Game can still change: queued or running. */
export function isGameLive(game: Game): game is LiveGame {
  return game.status === 'queued' || game.status === 'running'
}
