import type { ReactElement } from 'react'
import { Link } from 'react-router'
import { awaitsReferee, type Experiment } from '../api.ts'
import {
  accuracyOf,
  agentOn,
  endingWords,
  matchScore,
  type MatchGame,
  type MiniMatch,
} from '../miniMatches.ts'
import { formatDecimal } from '../resultsFormat.ts'
import { AdvantageLine } from './AdvantageLine.tsx'
import { AgentMark } from './AgentMark.tsx'
import { GameBoard } from '@/shared/components/GameBoard.tsx'
import { cn } from '@/shared/lib/utils.ts'

/**
 * Each Game pair as one small match (#217): its score, both final positions, how each Game ended and
 * who was ahead. It brings the board library, so load it on demand only.
 */
export function MiniMatches({
  matches,
  agents,
}: Readonly<{ matches: readonly MiniMatch[]; agents: Experiment['agents'] }>): ReactElement {
  return (
    <ul
      aria-label="Mini matches"
      className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(22rem,100%),1fr))]"
    >
      {matches.map((match) => (
        <MiniMatchCard key={match.games[0].game.id} match={match} agents={agents} />
      ))}
    </ul>
  )
}

function MiniMatchCard({
  match,
  agents,
}: Readonly<{ match: MiniMatch; agents: Experiment['agents'] }>): ReactElement {
  const { pair, games } = match
  const [{ top, bottom, number }] = games
  const title = pair === null ? 'Single Game' : `Mini match ${String(pair)}`
  const aborted = games.filter(({ game }) => game.status === 'aborted').length
  const score = matchScore(match)
  return (
    <li
      aria-label={pair === null ? `${title}: Game ${String(number)}` : title}
      className="flex min-w-0 flex-col gap-3 rounded-xl border bg-foreground/5 p-4"
    >
      <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
      <p className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-sm font-medium">
        <span className="flex items-center gap-2 wrap-anywhere">
          <AgentMark agent={top} agents={agents} />
          {top.name}
        </span>
        {score === null ? (
          <span className="text-muted-foreground">
            {games.every(({ game }) => game.status === 'aborted') ? 'No score' : 'No score yet'}
          </span>
        ) : (
          <span className="font-scoreboard text-3xl font-semibold tabular-nums">{score}</span>
        )}
        <span className="flex items-center justify-end gap-2 text-right wrap-anywhere">
          {bottom.name}
          <AgentMark agent={bottom} agents={agents} />
        </span>
      </p>
      <div className="grid grid-cols-2 gap-4">
        {games.map((matchGame) => (
          <GameCell key={matchGame.game.id} matchGame={matchGame} />
        ))}
      </div>
      {games.some(({ game }) => game.winning_chances?.length) && (
        <p className="text-xs text-muted-foreground">
          {`Above the middle line ${top.name} is ahead, below it ${bottom.name}.`}
        </p>
      )}
      {pair !== null && aborted > 0 && (
        <p className="text-xs text-muted-foreground">
          {aborted === games.length
            ? 'Both Games were aborted, so there is no score.'
            : 'One Game was aborted and does not count.'}
        </p>
      )}
    </li>
  )
}

/** One Game of a mini match: the whole cell is a link to the Game viewer. */
function GameCell({ matchGame }: Readonly<{ matchGame: MatchGame }>): ReactElement {
  const { game, number, top, bottom, topSide } = matchGame
  const name = `Game ${String(number)}`
  const over = game.status === 'finished' || game.status === 'aborted'
  const accuracy = (agent: typeof top, side: typeof topSide) =>
    `${agent.name} ${formatDecimal(accuracyOf(matchGame, side), 1)}`
  return (
    <div
      role="group"
      aria-label={name}
      className="relative flex min-w-0 flex-col gap-1.5 rounded-lg text-sm has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-focus"
    >
      <div className={cn(game.status === 'queued' && 'opacity-50')}>
        <GameBoard
          small
          fen={game.fen}
          label={`${name}: ${over ? 'final' : game.status === 'running' ? 'current' : 'starting'} position`}
        />
      </div>
      <AdvantageLine matchGame={matchGame} />
      <Link
        to={`/games/${game.id}`}
        className="font-medium underline underline-offset-4 outline-none after:absolute after:inset-0"
      >
        {name}
      </Link>
      <p className="wrap-anywhere text-muted-foreground">
        {`${agentOn(matchGame, 'white').name} plays White`}
      </p>
      <p className="wrap-anywhere">{endingWords(matchGame)}</p>
      {awaitsReferee(game) && (
        <p className="text-muted-foreground">The referee has not judged it yet</p>
      )}
      {(game.white_accuracy !== null || game.black_accuracy !== null) && (
        <p className="wrap-anywhere text-muted-foreground tabular-nums">
          {`Accuracy: ${accuracy(top, topSide)}, ${accuracy(bottom, topSide === 'white' ? 'black' : 'white')}`}
        </p>
      )}
    </div>
  )
}
