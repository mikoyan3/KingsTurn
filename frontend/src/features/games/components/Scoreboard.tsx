import type { ReactElement } from 'react'
import { CountedMatchScore, useHeadToHead, type Experiment } from '@/features/experiments'
import { Scoreboard as TwoSides, type ScoreboardSide } from '@/shared/components/Scoreboard.tsx'
import { isGameLive, type Game } from '../api/game.ts'
import { agentColour, agentsBy, gameState, type Side } from '../turnFacts.ts'
import { agentName, agentSetup, modelName } from '@/shared/lib/modelNames.ts'

/**
 * The match at a glance (product design §11, #212): each Agent on its own side with its Model, its
 * setup (Harness version) and, in words, the colour it plays; between them the match score of the two
 * in this Experiment, and how this Game stands. `agents` are the Experiment's, once loaded: until
 * then the Agent's own name stands in for its setup.
 */
export function Scoreboard({
  game,
  agents,
}: Readonly<{ game: Game; agents: Experiment['agents'] | undefined }>): ReactElement {
  return (
    <TwoSides left={agentSide(game, 'white', agents)} right={agentSide(game, 'black', agents)}>
      {game.white_agent.id === game.black_agent.id ? (
        // Self-play: its wins are its losses, so a score would say nothing.
        <p className="text-xs text-muted-foreground">One Agent plays both sides</p>
      ) : (
        <MatchScore game={game} />
      )}
      <p role="status" className="text-sm font-medium">
        {gameState(game)}
      </p>
    </TwoSides>
  )
}

function agentSide(
  game: Game,
  side: Side,
  agents: Experiment['agents'] | undefined,
): ScoreboardSide {
  const { agent } = agentsBy(game, side)
  const setup =
    agents?.find(({ id }) => id === agent.id)?.harness_version.name ??
    agentSetup(agent) ??
    agent.name
  return {
    agentName: agentName(agent),
    model: modelName(agent),
    colour: agentColour(game, side),
    details: (
      <>
        <span className="font-semibold">{side === 'white' ? 'Plays White' : 'Plays Black'}</span>
        {` · ${setup}`}
      </>
    ),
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
  const scoreClass = 'font-scoreboard text-3xl whitespace-nowrap tabular-nums'
  return (
    <>
      {headToHead.data === undefined ? (
        <p aria-hidden className={`${scoreClass} text-muted-foreground`}>
          –
        </p>
      ) : (
        <CountedMatchScore
          record={headToHead.data ?? { wins: 0, draws: 0, losses: 0 }}
          className={scoreClass}
        />
      )}
      <p className="text-xs text-muted-foreground">
        {known
          ? 'Match score in this Experiment'
          : headToHead.isError
            ? 'Match score could not be loaded'
            : 'Loading the match score…'}
      </p>
    </>
  )
}
