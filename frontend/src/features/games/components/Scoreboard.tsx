import type { ReactElement } from 'react'
import { useHeadToHead, type Experiment } from '@/features/experiments'
import { isGameLive, type Game } from '../api/game.ts'
import { agentColour, agentsBy, gameState, type Side } from '../turnFacts.ts'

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
    <section
      aria-label="Scoreboard"
      className="glass-panel grid shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] overflow-hidden"
    >
      <AgentSide game={game} side="white" agents={agents} />
      <div className="flex flex-col items-center justify-center px-3 py-2 text-center max-lg:max-w-40">
        {game.white_agent.id === game.black_agent.id ? (
          // Self-play: its wins are its losses, so a score would say nothing.
          <p className="text-xs text-muted-foreground">One Agent plays both sides</p>
        ) : (
          <MatchScore game={game} />
        )}
        <p role="status" className="text-sm font-medium">
          {gameState(game)}
        </p>
      </div>
      <AgentSide game={game} side="black" agents={agents} />
    </section>
  )
}

function AgentSide({
  game,
  side,
  agents,
}: Readonly<{ game: Game; side: Side; agents: Experiment['agents'] | undefined }>) {
  const { agent } = agentsBy(game, side)
  const setup = agents?.find(({ id }) => id === agent.id)?.harness_version.name ?? agent.name
  const colour = agentColour(game, side)
  const white = side === 'white'
  return (
    <div
      role="group"
      aria-label={agent.name}
      className={`flex min-w-0 flex-col justify-center gap-1 px-3 py-2 lg:px-6 ${
        white ? 'border-l-8' : 'border-r-8 text-right'
      }`}
      style={{
        borderColor: colour,
        // Fades towards the score, so the text stands on mostly plain glass.
        backgroundImage: `linear-gradient(to ${white ? 'right' : 'left'}, color-mix(in oklab, ${colour} 30%, transparent), transparent)`,
      }}
    >
      <p className="font-scoreboard text-xl wrap-anywhere lg:text-3xl">{agent.model}</p>
      <p className="text-sm wrap-anywhere">
        <span className="font-semibold">{white ? 'Plays White' : 'Plays Black'}</span>
        {` · ${setup}`}
      </p>
    </div>
  )
}

/** The wins of each Agent against the other in this Experiment, a draw as half a point each. */
function MatchScore({ game }: Readonly<{ game: Game }>) {
  const headToHead = useHeadToHead(
    game.experiment_id,
    game.white_agent.id,
    game.black_agent.id,
    !isGameLive(game),
  )
  if (headToHead.data === undefined) {
    return (
      <p className="text-xs text-muted-foreground">
        {headToHead.isError ? 'Match score could not be loaded' : 'Loading the match score…'}
      </p>
    )
  }
  const { wins, draws, losses } = headToHead.data ?? { wins: 0, draws: 0, losses: 0 }
  return (
    <>
      <p className="font-scoreboard text-3xl whitespace-nowrap tabular-nums">
        {`${points(wins, draws)} : ${points(losses, draws)}`}
      </p>
      <p className="text-xs text-muted-foreground">Match score in this Experiment</p>
    </>
  )
}

/** `2`, `2½`, `½`. */
function points(wins: number, draws: number): string {
  const whole = wins + Math.floor(draws / 2)
  if (draws % 2 === 0) return String(whole)
  return whole === 0 ? '½' : `${whole}½`
}
