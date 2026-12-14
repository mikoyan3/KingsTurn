import type { ReactElement, ReactNode } from 'react'
import { Link } from 'react-router'
import { ModelName } from '@/shared/components/ModelName.tsx'
import { formatDateTime, formatWords } from '@/shared/lib/format.ts'
import { modelName } from '@/shared/lib/modelNames.ts'
import { cn } from '@/shared/lib/utils.ts'
import { Button, buttonVariants } from '@/shared/ui/button.tsx'
import { isGameLive, type Game } from './api/game.ts'
import { useGame } from './api/games.ts'
import { PlaybackBoard } from './components/PlaybackBoard.tsx'
import { isTurnComplete, lastShownTurn, type Playback } from './playback.ts'
import { moveLabel, replayGame } from './replay.ts'
import { turnWords } from './steps.ts'
import { agentsBy, asksForExplanation, gameState, liveTurn, winningSide } from './turnFacts.ts'
import { usePlayback } from './usePlayback.ts'

/**
 * One Game at a glance, for Home (#214), in Final mix's look (#256): a pulsing "Live now", a headline
 * by the Model's name ("Llama 3.3 played Qe7"), the words behind the Move shown, "Watch the game" and
 * "See the match", and the board in Final mix's large frame, playing a running Game one Move at a
 * time. A finished Game shows its end and who won.
 */
export function GamePreview({ gameId }: Readonly<{ gameId: string }>): ReactElement {
  const game = useGame(gameId)
  // A failed poll keeps the data it had: keep showing it, the next poll may succeed.
  if (game.data) return <Preview game={game.data} />
  if (game.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm">
        <h1 className="sr-only">Home</h1>
        <p>{`The game could not be loaded: ${game.error.message}`}</p>
        <Button variant="secondary" onClick={() => void game.refetch()}>
          Try again
        </Button>
      </div>
    )
  }
  return (
    <>
      <h1 className="sr-only">Home</h1>
      <p role="status" className="text-sm text-muted-foreground">
        Loading the game…
      </p>
    </>
  )
}

function Preview({ game }: Readonly<{ game: Game }>): ReactElement {
  const moves = replayGame(game)
  const live = isGameLive(game)
  // Home is an ordinary page: ← / → stay the browser's.
  const { playback, behind } = usePlayback(game.turns, live, { arrowKeys: false })
  const shownTurns = game.turns.slice(0, lastShownTurn(playback) + 1)
  const shown = shownTurns.at(-1)
  // Its Message says it best; a reasoning Model may have returned only its Reasoning.
  const words = shown && turnWords(shown, asksForExplanation(game, shown.color)).at(-1)
  const over = !live && behind === 0
  const turnsBehind = `${behind} ${behind === 1 ? 'turn' : 'turns'} behind the real game`

  return (
    <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_min(46vh,430px)] lg:gap-[7vw]">
      <div className="flex min-w-0 flex-col items-start">
        <p className="text-sm font-semibold tabular-nums">
          {over ? (
            `Latest result${game.status === 'finished' ? ` · ${formatDateTime(game.finished_at)}` : ''}`
          ) : live ? (
            <>
              <span className="live-now">Live now</span>
              {behind > 0 && ` · ${turnsBehind}`}
            </>
          ) : (
            `The game is over · showing its last turns, ${turnsBehind}`
          )}
        </p>
        {/* Two lines high during a Game, so the text below does not move as the Agents take turns. */}
        <h1
          className={cn(
            'mt-3.5 mb-4.5 text-3xl font-bold tracking-tight wrap-anywhere',
            !over && 'min-h-[2lh]',
          )}
        >
          {over ? resultHeadline(game) : liveHeadline(game, playback, behind)}
        </h1>
        {shown && words && (
          <p className="line-clamp-3 max-w-[46ch] text-base wrap-anywhere text-muted-foreground">
            {`${sideName(game, shown.color)}${words.label === 'Reasoning' ? ', reasoning,' : ''} on ${moveLabel(shown)}: “${words.text}”`}
          </p>
        )}
        <div className="mt-6.5 flex flex-wrap gap-2">
          <Link to={`/games/${game.id}`} className={buttonVariants({ variant: 'default' })}>
            Watch the game
          </Link>
          <Link
            to={`/experiments/${game.experiment_id}`}
            className={buttonVariants({ variant: 'outline' })}
          >
            See the match
          </Link>
        </div>
      </div>
      <div className="w-[min(46vh,430px)] max-w-full max-lg:order-first max-lg:justify-self-center">
        <PlaybackBoard game={game} moves={moves} playback={playback} frame="home" />
      </div>
    </div>
  )
}

/**
 * The side by its Model's display name ("Llama 3.3"); "White" or "Black" when both sides play the
 * same Model, where the name would not tell them apart.
 */
function sideName(game: Game, color: string): string {
  const { agent, opponent } = agentsBy(game, color)
  if (agent.model === opponent.model) return color === 'white' ? 'White' : 'Black'
  return modelName(agent)
}

/** {@link sideName} with the deployment name in a tooltip, for the headline. */
function Side({ game, color }: Readonly<{ game: Game; color: string }>): ReactNode {
  const { agent, opponent } = agentsBy(game, color)
  if (agent.model === opponent.model) return sideName(game, color)
  return <ModelName model={agent} />
}

/** How a Game that is over ended: "GPT-4.1 mini won by checkmate", "Drawn by stalemate". */
function resultHeadline(game: Game): ReactNode {
  if (game.status !== 'finished') return gameState(game)
  const winner = winningSide(game.result)
  if (winner === null) return `Drawn by ${formatWords(game.termination)}`
  const how =
    game.termination === 'forfeit'
      ? `forfeit (${formatWords(game.forfeit_reason ?? 'unknown')})`
      : formatWords(game.termination)
  return (
    <>
      <Side game={game} color={winner} />
      {` won by ${how}`}
    </>
  )
}

/** Who is thinking at this point of the playback, or what the Turn just shown did. */
function liveHeadline(game: Game, playback: Playback, behind: number): ReactNode {
  const focus = game.turns[playback.turn]
  if (focus && !isTurnComplete(playback)) return <Thinking game={game} color={focus.color} />
  const inProgress = behind === 0 && playback.phase.kind !== 'move' ? liveTurn(game) : null
  if (inProgress) return <Thinking game={game} color={inProgress.color} />
  if (!focus) return gameState(game)
  return (
    <>
      <Side game={game} color={focus.color} />
      {focus.outcome === 'move' ? ` played ${focus.move_san}` : ' ended the game without a move'}
    </>
  )
}

function Thinking({ game, color }: Readonly<{ game: Game; color: string }>): ReactElement {
  return (
    <>
      <Side game={game} color={color} />
      {' is thinking'}
    </>
  )
}
