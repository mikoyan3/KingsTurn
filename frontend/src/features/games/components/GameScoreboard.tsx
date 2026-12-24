import type { ReactElement } from 'react'
import { CountedMatchScore, useHeadToHead, type Experiment } from '@/features/experiments'
import {
  SCOREBOARD_SCORE_CLASS,
  Scoreboard,
  type ScoreboardSide,
} from '@/shared/components/Scoreboard.tsx'
import { agentFill } from '@/shared/lib/modelColours.ts'
import { isGameLive, type Game } from '../api/game.ts'
import { agentsBy, colourName, gameState } from '../turnFacts.ts'
import type { Side } from '@/shared/lib/side.ts'
import { agentName, agentSetup, modelName } from '@/shared/lib/modelNames.ts'

/**
 * The match at a glance in Final mix's slabs (#212, #254): each Agent on its Model's fill with the
 * colour it plays and its setup (Harness version) under its name, the side not thinking dimmed;
 * between them the match score of the two in this Experiment, and how this Game stands. `agents`
 * are the Experiment's, once loaded: until then the Agent's own name stands in for its setup.
 */
export function GameScoreboard({
  game,
  agents,
  thinking,
}: Readonly<{
  game: Game
  agents: Experiment['agents'] | undefined
  /** The side whose Turn is being played or replayed; `null` when neither. */
  thinking: Side | null
}>): ReactElement {
  const side = (color: Side) =>
    agentSide(game, color, agents, thinking !== null && thinking !== color)
  return (
    <Scoreboard left={side('white')} right={side('black')}>
      {game.white_agent.id === game.black_agent.id ? (
        // Self-play: its wins are its losses, so a score would say nothing.
        <p className="text-xs text-muted-foreground">One agent plays both sides</p>
      ) : (
        <MatchScore game={game} />
      )}
      <p role="status" className="text-xs font-medium">
        {gameState(game)}
      </p>
    </Scoreboard>
  )
}

function agentSide(
  game: Game,
  side: Side,
  agents: Experiment['agents'] | undefined,
  dimmed: boolean,
): ScoreboardSide {
  const { agent, opponent } = agentsBy(game, side)
  const setup =
    agents?.find(({ id }) => id === agent.id)?.harness_version.name ??
    agentSetup(agent) ??
    agent.name
  return {
    agentName: agentName(agent),
    model: modelName(agent),
    fill: agentFill(agent, [opponent]),
    details: `${colourName(side)}, ${setup}`,
    dimmed,
  }
}

/**
 * The wins of each Agent against the other in this Experiment, a draw as half a point each. A dash
 * holds the score's place until it is known, so that the board and the panels below do not move when
 * it arrives (#245).
 */
function MatchScore({ game }: Readonly<{ game: Game }>) {
  const headToHead = useHeadToHead(
    game.experiment_id,
    game.white_agent.id,
    game.black_agent.id,
    !isGameLive(game),
  )
  const known = headToHead.data !== undefined
  return (
    <>
      {headToHead.data === undefined ? (
        <p aria-hidden className={SCOREBOARD_SCORE_CLASS}>
          –
        </p>
      ) : (
        <CountedMatchScore
          record={headToHead.data ?? { wins: 0, draws: 0, losses: 0 }}
          className={SCOREBOARD_SCORE_CLASS}
        />
      )}
      <p className="text-xs text-muted-foreground">
        {known
          ? 'Match score'
          : headToHead.isError
            ? 'Match score could not be loaded'
            : 'Loading the match score…'}
      </p>
    </>
  )
}
