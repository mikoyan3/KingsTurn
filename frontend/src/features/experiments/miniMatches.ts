/**
 * An Experiment's Games as mini matches (#217, product design §11.9): which Games belong together,
 * which Agent is on top, the score between them and how each Game ended, in plain words.
 */
import type { Experiment, ExperimentGame } from './api.ts'
import { briefAgentName } from './findings.ts'
import { formatMatchScore, gamesIn } from './resultsFormat.ts'
import { agentColour } from '@/shared/lib/modelColours.ts'
import { formatWords } from '@/shared/lib/format.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'

type Agents = Experiment['agents']
/** The colour a Player has in a Game. */
export type Side = 'white' | 'black'

export function otherSide(side: Side): Side {
  return side === 'white' ? 'black' : 'white'
}

/** An Agent as a mini match shows it. */
export interface MatchAgent {
  readonly id: string
  readonly model: string
  /** In few words; see {@link briefAgentName}. */
  readonly name: string
  readonly colour: string
}

/** A Game with its place in the Experiment, and who sits where in its mini match. */
export interface MatchGame {
  readonly game: ExperimentGame
  /** Its number in the order the worker plays the Games, from 1. */
  readonly number: number
  /** The Agent on top: the one the Experiment lists first, whichever colour it plays. */
  readonly top: MatchAgent
  readonly bottom: MatchAgent
  readonly topSide: Side
}

/** A Game pair, or a Game that stands alone. */
export interface MiniMatch {
  /** The number of its Game pair; `null` for a Game that stands alone. */
  readonly pair: number | null
  /** One Game, or the two of a pair in the order they are played. */
  readonly games: readonly [MatchGame, ...MatchGame[]]
}

/** Each Game with its number and its two Agents, in play order. */
export function matchGames(games: readonly ExperimentGame[], agents: Agents): MatchGame[] {
  return games.map((game, index) => {
    const { white_agent: white, black_agent: black } = game
    const topSide = isListedBefore(black.id, white.id, agents) ? 'black' : 'white'
    const matchAgent = (side: Side): MatchAgent => {
      const agent = side === 'white' ? white : black
      const name = briefAgentName(agent, agents)
      return {
        id: agent.id,
        model: agent.model,
        // An Agent against itself: only the side tells the two apart.
        name: white.id === black.id ? `${name} (${side === 'white' ? 'White' : 'Black'})` : name,
        colour: agentColour(agent, agents),
      }
    }
    return {
      game,
      number: index + 1,
      top: matchAgent(topSide),
      bottom: matchAgent(otherSide(topSide)),
      topSide,
    }
  })
}

/** Whether `id` comes before `other` in the Experiment; Agents it does not list come last, by id. */
function isListedBefore(id: string, other: string, agents: Agents): boolean {
  const place = (agentId: string) => {
    const index = agents.findIndex((agent) => agent.id === agentId)
    return index === -1 ? agents.length : index
  }
  const [own, others] = [place(id), place(other)]
  return own === others ? id < other : own < others
}

/** The Games as mini matches, in play order. */
export function miniMatches(games: readonly MatchGame[]): MiniMatch[] {
  const matches: MiniMatch[] = []
  for (const matchGame of games) {
    const { pair } = matchGame.game
    const last = matches.at(-1)
    // The two Games of a pair are neighbours, by the definition of a pair.
    if (last && pair !== null && last.pair === pair) {
      matches[matches.length - 1] = { pair, games: [...last.games, matchGame] }
    } else {
      matches.push({ pair, games: [matchGame] })
    }
  }
  return matches
}

/** The Agent who plays `side`. */
export function agentOn({ top, bottom, topSide }: MatchGame, side: Side): MatchAgent {
  return side === topSide ? top : bottom
}

/** The score, the Agent on top first (`1½ : ½`), or `null` before a Game of it has a result. */
export function matchScore({ games }: MiniMatch): string | null {
  const won = { wins: 0, draws: 0, losses: 0 }
  for (const { game, topSide } of games) {
    if (game.result === null) continue
    const winner = winningSide(game.result)
    if (winner === null) won.draws += 1
    else if (winner === topSide) won.wins += 1
    else won.losses += 1
  }
  return gamesIn(won) === 0 ? null : formatMatchScore(won)
}

function winningSide(result: string): Side | null {
  return result === '1-0' ? 'white' : result === '0-1' ? 'black' : null
}

/** What exceeded a Turn budget, as said of the Agent that forfeited, by the API's reason. */
const FORFEITS: Readonly<Record<string, string>> = {
  illegal_move_limit: 'tried too many illegal moves',
  malformed_tool_call_limit: 'made too many tool calls that could not be read',
  model_call_limit: 'used all its model calls without making a move',
}

const DRAWS: Readonly<Record<string, string>> = {
  stalemate: 'Draw by stalemate',
  insufficient_material: 'Draw: too few pieces left to checkmate',
  threefold_repetition: 'Draw: the same position three times',
  fifty_moves: 'Draw: 50 moves without a capture or a pawn move',
}

/** How a Game ended and who won it, or how it stands, in plain words. */
export function endingWords(matchGame: MatchGame): string {
  const { game } = matchGame
  switch (game.status) {
    case 'queued':
      return 'Waiting in the queue'
    case 'running':
      return 'Being played now'
    case 'aborted':
      return 'Aborted, no result'
    case 'finished': {
      const how = game.termination ?? 'unknown ending'
      const winner = game.result === null ? null : winningSide(game.result)
      if (winner === null) return DRAWS[how] ?? `Draw: ${formatWords(how)}`
      const won = `${agentOn(matchGame, winner).name} won`
      if (how !== 'forfeit') return `${won} by ${formatWords(how)}`
      const loser = agentOn(matchGame, otherSide(winner)).name
      const reason = game.forfeit_reason ?? 'unknown reason'
      return `${won}: ${loser} ${FORFEITS[reason] ?? `forfeited (${formatWords(reason)})`}`
    }
    default:
      return unreachable(game.status)
  }
}

/** Which position of a Game its picture shows. */
const POSITION_SHOWN: Readonly<Record<ExperimentGame['status'], string>> = {
  queued: 'starting',
  running: 'current',
  finished: 'final',
  aborted: 'final',
}

/** Names the picture of a Game's position: `Game 3: final position` once it is over. */
export function positionLabel({ game, number }: MatchGame): string {
  return `Game ${String(number)}: ${POSITION_SHOWN[game.status]} position`
}

/** The Accuracy of the Agent on `side`; `null` until the Referee has judged a Move of it. */
export function accuracyOf({ game }: MatchGame, side: Side): number | null {
  return side === 'white' ? game.white_accuracy : game.black_accuracy
}

/** The Winning chances of the Agent on top after each Move; `null` until the Game is judged. */
export function topChances({ game, topSide }: MatchGame): readonly number[] | null {
  if (game.winning_chances === null || topSide === 'white') return game.winning_chances
  return game.winning_chances.map((chances) => -chances)
}

/** The points the Agent on `side` took from the Game (`1`, `½`, `0`); `null` before it has a result. */
export function pointsOf({ game }: MatchGame, side: Side): string | null {
  if (game.result === null) return null
  const winner = winningSide(game.result)
  if (winner === null) return '½'
  return winner === side ? '1' : '0'
}
