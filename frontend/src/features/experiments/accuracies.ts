/** The Accuracy of every judged Game of an Experiment, per Agent (#218). */
import type { AgentRow } from './agentRows.ts'
import type { Experiment, ExperimentGame } from './api.ts'
import { accuracyOf, agentOn, matchGames } from './miniMatches.ts'
import { otherSide } from '@/shared/lib/side.ts'
import { formatDecimal } from '@/shared/lib/format.ts'

/** One Agent's Accuracy in one Game. */
export interface GameAccuracy {
  readonly gameId: string
  /** The Game's number in the order the worker plays them, as on the Games tile. */
  readonly number: number
  readonly accuracy: number
  /** `Game 2: gpt-4.1-mini 82.0, against Llama-3.3-70B-Instruct`. */
  readonly label: string
}

export interface AgentAccuracies extends AgentRow {
  /** In play order. */
  readonly games: readonly GameAccuracy[]
}

/** Each of `rows` with its judged Games; an Agent that plays itself has two entries for one Game. */
export function agentAccuracies(
  rows: readonly AgentRow[],
  games: readonly ExperimentGame[],
  agents: Experiment['agents'],
): AgentAccuracies[] {
  const played = matchGames(games, agents).flatMap((matchGame) =>
    (['white', 'black'] as const).flatMap((side) => {
      const accuracy = accuracyOf(matchGame, side)
      if (accuracy === null) return []
      const agent = agentOn(matchGame, side)
      const opponent = agentOn(matchGame, otherSide(side))
      const { game, number } = matchGame
      const label =
        `Game ${String(number)}: ${agent.name} ${formatDecimal(accuracy, 1)}, ` +
        `against ${opponent.name}`
      return [{ agentId: agent.id, game: { gameId: game.id, number, accuracy, label } }]
    }),
  )
  return rows.map((row) => ({
    ...row,
    games: played.filter(({ agentId }) => agentId === row.row.agent.id).map(({ game }) => game),
  }))
}

/** How many Games the Referee has judged. */
export function judgedGames(accuracies: readonly AgentAccuracies[]): number {
  return new Set(accuracies.flatMap(({ games }) => games.map(({ gameId }) => gameId))).size
}
