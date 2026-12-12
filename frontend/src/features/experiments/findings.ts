/**
 * The titles of an Experiment's tiles (#215, product design §11): each states the tile's main
 * finding, written by fixed rules from the served numbers, never by a Model. Below
 * {@link FEW_GAMES} Games a title says "so far"; where a number it needs is missing, it is neutral.
 */
import type { Experiment, ExperimentResults, HeadToHead, LeaderboardRow } from './api.ts'
import { gameCount } from './status.ts'
import type { TileSlug } from './tiles.ts'
import { EVEN_ACCURACY_GAP } from '@/shared/lib/evenlyMatched.ts'
import { formatNumber, formatSpend } from '@/shared/lib/format.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'

/** Below this many Games a finding is worded with care (spec #207). */
const FEW_GAMES = 5
/** Tool-call rates closer than this, in calls per Turn, count as even. */
const EVEN_TOOL_CALL_GAP = 0.1

type NamedAgent = Readonly<{ id: string; name: string; model: string }>

/** An Agent in few words: its Model, or its full name when another of the Agents has that Model. */
export function shortName(agent: NamedAgent, agents: readonly NamedAgent[]): string {
  const shared = agents.some(({ id, model }) => model === agent.model && id !== agent.id)
  return shared ? agent.name : agent.model
}

/** `finding`, marked as early while it rests on few Games. */
export function withCare(finding: string, games: number): string {
  return games < FEW_GAMES ? `${finding} so far` : finding
}

/** `agentId`'s record against `opponentId`; `undefined` before they have finished a Game. */
export function recordBetween(
  results: ExperimentResults,
  agentId: string,
  opponentId: string,
): HeadToHead | undefined {
  return results.head_to_head.find(
    (cell) => cell.agent_id === agentId && cell.opponent_id === opponentId,
  )
}

/**
 * Who leads by `value` (higher leads), and the number of Games behind the comparison with the next
 * one: the smaller of their two counts. `leader` is `null` when the two are within `evenGap`.
 * `null` as a whole when there is nothing to compare, or any Agent's value is missing.
 */
function comparison(
  rows: readonly LeaderboardRow[],
  value: (row: LeaderboardRow) => number | null,
  evenGap: number,
): { leader: LeaderboardRow | null; games: number } | null {
  const known = rows.flatMap((row) => {
    const own = value(row)
    return own === null ? [] : [{ row, own }]
  })
  const [first, second] = known.sort((a, b) => b.own - a.own)
  if (!first || !second || known.length < rows.length) return null
  const gap = first.own - second.own
  return {
    leader: gap === 0 || gap < evenGap ? null : first.row,
    games: Math.min(first.row.games, second.row.games),
  }
}

/**
 * Who leads by Rating among the Agents that have played; see {@link comparison}. Ratings are
 * compared in whole points, as the screens show them, so equal ones never have a leader.
 */
export function ratingComparison(results: ExperimentResults): ReturnType<typeof comparison> {
  return comparison(
    results.leaderboard.filter((row) => row.games > 0),
    (row) => Math.round(row.rating.rating),
    0,
  )
}

/** "Who is ahead": the score between two Agents, the Rating among more. */
export function aheadTitle({ agents }: Experiment, results: ExperimentResults | undefined): string {
  const neutral = 'Who is ahead'
  const [first, second, ...others] = agents
  if (!results || !first || !second) return neutral
  if (others.length === 0) {
    const record = recordBetween(results, first.id, second.id)
    if (!record) return neutral
    const games = record.wins + record.draws + record.losses
    if (record.wins === record.losses) return withCare('The score is level', games)
    const leader = record.wins > record.losses ? first : second
    return withCare(`${shortName(leader, agents)} is ahead`, games)
  }
  const ratings = ratingComparison(results)
  if (!ratings) return neutral
  return withCare(
    ratings.leader
      ? `${shortName(ratings.leader.agent, agents)} is ahead`
      : 'The top Ratings are level',
    ratings.games,
  )
}

/** "Games": how many of the Experiment's Games have a result. */
export function gamesTitle({ games }: Experiment): string {
  const total = gameCount(games)
  if (total === 0) return 'No Games yet'
  return withCare(
    `${formatNumber(games.finished)} of ${formatNumber(total)} Games played`,
    games.finished,
  )
}

/** "Play quality": who has the higher Accuracy, by the same gap as the Game viewer's verdict. */
export function qualityTitle(
  { agents }: Experiment,
  results: ExperimentResults | undefined,
): string {
  const accuracy =
    results && comparison(results.leaderboard, (row) => row.accuracy, EVEN_ACCURACY_GAP)
  if (!accuracy) return 'Play quality'
  // The API does not say whose Games still await the Referee, so all of them may be these two's.
  const judged = accuracy.games - results.games_awaiting_evaluation
  return withCare(
    accuracy.leader
      ? `${shortName(accuracy.leader.agent, agents)} plays ${more(results)} accurately`
      : 'Play is evenly matched',
    judged,
  )
}

/** "Tool use": who makes more tool calls in a Turn. */
export function toolsTitle({ agents }: Experiment, results: ExperimentResults | undefined): string {
  const calls =
    results && comparison(results.leaderboard, (row) => row.tool_calls_per_turn, EVEN_TOOL_CALL_GAP)
  if (!calls) return 'Tool use'
  return withCare(
    calls.leader
      ? `${shortName(calls.leader.agent, agents)} makes ${more(results)} tool calls per Turn`
      : 'Tool calls per Turn are about even',
    calls.games,
  )
}

/** "Cost": what the Experiment has spent. */
export function costTitle({ games, spend_usd }: Experiment): string {
  const spend = Number(spend_usd)
  if (spend === 0) return 'Nothing spent yet'
  return withCare(`${formatSpend(spend)} spent`, games.finished)
}

/** "more" of two Agents, "most" of three or more. */
function more({ leaderboard }: ExperimentResults): string {
  return leaderboard.length > 2 ? 'most' : 'more'
}

/** The title of the tile at `slug`. */
export function tileTitle(
  slug: TileSlug,
  experiment: Experiment,
  results: ExperimentResults | undefined,
): string {
  switch (slug) {
    case 'ahead':
      return aheadTitle(experiment, results)
    case 'games':
      return gamesTitle(experiment)
    case 'quality':
      return qualityTitle(experiment, results)
    case 'tools':
      return toolsTitle(experiment, results)
    case 'cost':
      return costTitle(experiment)
    default:
      return unreachable(slug)
  }
}
