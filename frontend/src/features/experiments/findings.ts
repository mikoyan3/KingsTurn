/**
 * The titles of an Experiment's tiles (#215, product design §11) and of the graphs about play
 * quality (#218): each states the main finding, written by fixed rules from the served numbers, never by a Model. Below
 * {@link FEW_GAMES} Games a title says "so far"; where a number it needs is missing, it is neutral.
 *
 * One file although it is long: every title and sentence that an Experiment's tiles and graphs make from the numbers is here,
 * under the same rules of care and evenness, so a reader can check them against each other.
 */
import type { Experiment, ExperimentResults, HeadToHead, LeaderboardRow } from './api.ts'
import { bestOrGreatShare } from './moveShares.ts'
import { couldOnlyPlay } from './offeredTools.ts'
import { gamesIn } from './resultsFormat.ts'
import { gameCount } from './status.ts'
import type { TileSlug } from './tiles.ts'
import { EVEN_ACCURACY_GAP } from '@/shared/lib/evenlyMatched.ts'
import { countOf, formatNumber, formatSpend, formatUsd } from '@/shared/lib/format.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import { agentName, modelName, type AgentNaming } from '@/shared/lib/modelNames.ts'

/** Below this many Games a finding is worded with care (spec #207). */
export const FEW_GAMES = 5
/** Tool-call rates closer than this, in calls per Turn, count as even. */
const EVEN_TOOL_CALL_GAP = 0.1
/** Blunders per 100 Moves, or Illegal move attempts per 100 Turns, closer than this count as even. */
const EVEN_RATE_GAP = 1
/** Accuracies spread (standard deviation) by amounts closer than this, in points, are as steady. */
const EVEN_SPREAD_GAP = 2
/** Illegal move attempts are said to come early or late only from this gap, per 100 Turns, … */
const EARLY_LATE_GAP = 5
/** … and only when the Agent has played this many Turns in both parts of its Games. */
const EARLY_LATE_TURNS = 20
/** The early part of a Game: up to this move number. */
const EARLY_MOVES = 10

type NamedAgent = AgentNaming & Readonly<{ id: string }>

/** An Agent in few words: its Model, or its Model and setup when another of the Agents has that Model. */
export function briefAgentName(agent: NamedAgent, agents: readonly NamedAgent[]): string {
  const isModelShared = agents.some(({ id, model }) => model === agent.model && id !== agent.id)
  return isModelShared ? agentName(agent) : modelName(agent)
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
 * Who leads by `value` (higher leads), and the number of `games` behind the comparison with the
 * next one: the smaller of their two counts. `leader` is `null` when the two are within `evenGap`.
 * `null` as a whole when there is nothing to compare, or any Agent's value is missing.
 */
function comparisonBy<Row>(
  rows: readonly Row[],
  value: (row: Row) => number | null,
  evenGap: number,
  games: (row: Row) => number,
): { leader: Row | null; games: number } | null {
  const known = rows.flatMap((row) => {
    const own = value(row)
    return own === null ? [] : [{ row, own }]
  })
  const [first, second] = known.sort((a, b) => b.own - a.own)
  if (!first || !second || known.length < rows.length) return null
  const gap = first.own - second.own
  return {
    leader: gap === 0 || gap < evenGap ? null : first.row,
    games: Math.min(games(first.row), games(second.row)),
  }
}

/** {@link comparisonBy} for the Agents of a leaderboard, with their finished Games. */
function comparison(
  rows: readonly LeaderboardRow[],
  value: (row: LeaderboardRow) => number | null,
  evenGap: number,
): ReturnType<typeof comparisonBy<LeaderboardRow>> {
  return comparisonBy(rows, value, evenGap, (row) => row.games)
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
    const games = gamesIn(record)
    if (record.wins === record.losses) return withCare('The score is level', games)
    const leader = record.wins > record.losses ? first : second
    return withCare(`${briefAgentName(leader, agents)} is ahead`, games)
  }
  const ratings = ratingComparison(results)
  if (!ratings) return neutral
  return withCare(
    ratings.leader
      ? `${briefAgentName(ratings.leader.agent, agents)} is ahead`
      : 'The top ratings are level',
    ratings.games,
  )
}

/** Shares of best or great Moves closer than this, in percentage points, count as even. */
const EVEN_SHARE_GAP = 1

/**
 * The measures of research design §33.11 that can say why the leader of two is ahead, in the words
 * of a sentence.
 */
const REASONS: readonly {
  readonly words: string
  readonly value: (row: LeaderboardRow) => number | null
  readonly evenGap: number
  readonly lowerIsBetter?: true
}[] = [
  { words: 'plays more accurately', value: (row) => row.accuracy, evenGap: EVEN_ACCURACY_GAP },
  {
    words: 'finds best or great moves more often',
    value: bestOrGreatShare,
    evenGap: EVEN_SHARE_GAP,
  },
  {
    words: 'tries fewer illegal moves',
    value: (row) => row.illegal_move_attempts_per_100_turns,
    evenGap: EVEN_RATE_GAP,
    lowerIsBetter: true,
  },
]

/**
 * The sentence under the opened "who is ahead" of two Agents (Final mix comparison E11, research
 * design §33.11): which measures the leader by score leads, and how much the score rests on. `null`
 * before the two have finished a Game, and for any other number of Agents.
 */
export function aheadSentence({ agents }: Experiment, results: ExperimentResults): string | null {
  const [first, second, ...others] = agents
  if (!first || !second || others.length > 0) return null
  const record = recordBetween(results, first.id, second.id)
  if (!record) return null
  const games = gamesIn(record)
  const sample =
    games < FEW_GAMES
      ? `${countOf(games, 'game')} is a small sample, so this could still change.`
      : `Based on ${countOf(games, 'game')} between them.`
  if (record.wins === record.losses) return `The score is level. ${sample}`
  const [leader, other] = record.wins > record.losses ? [first, second] : [second, first]
  const rowOf = (id: string) => results.leaderboard.find((row) => row.agent.id === id)
  const leaderRow = rowOf(leader.id)
  const otherRow = rowOf(other.id)
  const reasons = REASONS.filter(({ value, evenGap, lowerIsBetter }) => {
    const own = leaderRow && value(leaderRow)
    const theirs = otherRow && value(otherRow)
    if (own === undefined || own === null || theirs === undefined || theirs === null) return false
    const lead = lowerIsBetter ? theirs - own : own - theirs
    return lead > 0 && lead >= evenGap
  }).map(({ words }) => words)
  const name = briefAgentName(leader, agents)
  const why =
    reasons.length === 0
      ? `${name} wins more games, though not on these measures.`
      : `${name} ${listed(reasons)}.`
  return `${why} ${sample}`
}

/** "a", "a and b", "a, b and c". */
function listed(parts: readonly string[]): string {
  const last = parts.at(-1) ?? ''
  return parts.length < 2 ? last : `${parts.slice(0, -1).join(', ')} and ${last}`
}

/** "Games": how many of the Experiment's Games have a result. */
export function gamesTitle({ games }: Experiment): string {
  const total = gameCount(games)
  if (total === 0) return 'No games yet'
  return withCare(
    `${formatNumber(games.finished)} of ${formatNumber(total)} games played`,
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
      ? `${briefAgentName(accuracy.leader.agent, agents)} plays ${more(results)} accurately`
      : 'Play is evenly matched',
    judged,
  )
}

/** The graph of move classes: who makes more Blunders per 100 Moves. */
export function blundersTitle({ agents }: Experiment, results: ExperimentResults): string {
  const { leaderboard, games_awaiting_evaluation: awaiting } = results
  const blunders = comparison(leaderboard, (row) => row.blunders_per_100_moves, EVEN_RATE_GAP)
  if (!blunders) return 'How good the moves are'
  // As in `qualityTitle`: all waiting Games may be these two's.
  const judged = blunders.games - awaiting
  if (leaderboard.every((row) => row.blunders_per_100_moves === 0)) {
    return withCare('No blunders', judged)
  }
  return withCare(
    blunders.leader
      ? `${briefAgentName(blunders.leader.agent, agents)} blunders ${more(results)} often`
      : 'Blunders are about equally frequent',
    judged,
  )
}

/** The graph of every Game's Accuracy: whose Accuracy varies least from Game to Game. */
export function steadinessTitle(
  agents: readonly Readonly<{ name: string; accuracies: readonly number[] }>[],
): string {
  const steadiness = comparisonBy(
    agents,
    ({ accuracies }) => (accuracies.length < 2 ? null : -standardDeviation(accuracies)),
    EVEN_SPREAD_GAP,
    ({ accuracies }) => accuracies.length,
  )
  if (!steadiness) return 'How accuracy varies from game to game'
  if (!steadiness.leader) {
    return withCare('The agents are about equally steady', steadiness.games)
  }
  const steadier = agents.length > 2 ? 'the steadiest' : 'steadier'
  return withCare(`${steadiness.leader.name} is ${steadier} from game to game`, steadiness.games)
}

function standardDeviation(values: readonly number[]): number {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length)
}

/**
 * The graph of Illegal move attempts by move number: who makes more of them per 100 Turns, and
 * whether they come early or late in its Games.
 */
export function illegalMovesTitle({ agents }: Experiment, results: ExperimentResults): string {
  const { leaderboard } = results
  const attempts = comparison(
    leaderboard,
    (row) => row.illegal_move_attempts_per_100_turns,
    EVEN_RATE_GAP,
  )
  if (!attempts) return 'When illegal moves are tried'
  if (leaderboard.every((row) => row.illegal_move_attempts_per_100_turns === 0)) {
    return withCare('No illegal moves tried', attempts.games)
  }
  if (!attempts.leader) return withCare('Illegal moves are about equally frequent', attempts.games)
  const most = leaderboard.length > 2 ? 'the most' : 'more'
  return (
    withCare(
      `${briefAgentName(attempts.leader.agent, agents)} tries ${most} illegal moves`,
      attempts.games,
    ) + earlyOrLate(attempts.leader)
  )
}

function earlyOrLate({ illegal_move_attempts_by_move_number: plays }: LeaderboardRow): string {
  const early = attemptRate(plays.filter(({ move_number }) => move_number <= EARLY_MOVES))
  const late = attemptRate(plays.filter(({ move_number }) => move_number > EARLY_MOVES))
  if (Math.min(early.turns, late.turns) < EARLY_LATE_TURNS) return ''
  const gap = (late.rate ?? 0) - (early.rate ?? 0)
  if (Math.abs(gap) < EARLY_LATE_GAP) return ''
  return gap > 0
    ? `, above all after move ${String(EARLY_MOVES)}`
    : `, above all in the first ${String(EARLY_MOVES)} moves`
}

/** The Turns of `plays` and the Illegal move attempts per 100 of them, `null` without a Turn. */
export function attemptRate(plays: LeaderboardRow['illegal_move_attempts_by_move_number']): {
  turns: number
  rate: number | null
} {
  const turns = plays.reduce((sum, play) => sum + play.turns, 0)
  const attempts = plays.reduce((sum, play) => sum + play.illegal_move_attempts, 0)
  return { turns, rate: turns ? (100 * attempts) / turns : null }
}

/**
 * "Tool use": who makes more tool calls in a Turn. When playing a move was the only Tool, more calls
 * would only mean more rejected moves, so the title says that there was no choice.
 */
export function toolsTitle(experiment: Experiment, results: ExperimentResults | undefined): string {
  const neutral = 'Tool use'
  if (!results) return neutral
  if (couldOnlyPlay(experiment)) return 'The agents could only play a move'
  const { agents } = experiment
  const calls = comparison(
    results.leaderboard,
    (row) => row.tool_calls_per_turn,
    EVEN_TOOL_CALL_GAP,
  )
  if (!calls) return neutral
  return withCare(
    calls.leader
      ? `${briefAgentName(calls.leader.agent, agents)} makes ${more(results)} tool calls per turn`
      : 'Tool calls per turn are about even',
    calls.games,
  )
}

/** "Cost": what the Experiment has spent. */
export function costTitle({ games, spend_usd }: Experiment): string {
  const spend = Number(spend_usd)
  if (spend === 0) return 'Nothing spent yet'
  return withCare(`${formatSpend(spend)} spent`, games.finished)
}

/**
 * The sentence under the opened "Cost" (Final mix comparison E11): what the Games still queued or
 * running will cost at the average of those paid for so far, finished or aborted. `null` with
 * nothing to go on or to play.
 */
export function costPace({ games, spend_usd }: Experiment): string | null {
  const spend = Number(spend_usd)
  const paid = games.finished + games.aborted
  const remaining = games.queued + games.running
  if (spend === 0 || paid === 0 || remaining === 0) return null
  const about = formatUsd((spend / paid) * remaining)
  return remaining === 1
    ? `At this pace the remaining game costs about ${about}.`
    : `At this pace the remaining ${formatNumber(remaining)} games cost about ${about}.`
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
