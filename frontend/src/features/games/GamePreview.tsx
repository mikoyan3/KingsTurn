import type { ReactElement } from 'react'
import { Link } from 'react-router'
import { formatDateTime } from '@/shared/lib/format.ts'
import { cn } from '@/shared/lib/utils.ts'
import { Button, buttonVariants } from '@/shared/ui/button.tsx'
import { isGameLive, type Game } from './api/game.ts'
import { useGame } from './api/games.ts'
import { PlaybackBoard } from './components/PlaybackBoard.tsx'
import { isTurnComplete, lastShownTurn, type Playback } from './playback.ts'
import { moveLabel, replayGame } from './replay.ts'
import { turnWords } from './steps.ts'
import { asksForExplanation, gameState, liveTurn, sideLabel, winningSide } from './turnFacts.ts'
import { usePlayback } from './usePlayback.ts'
import { agentName } from '@/shared/lib/modelNames.ts'

/**
 * One Game at a glance, for Home (#214): a small board that plays a running Game one Move at a time,
 * who is thinking, the last Move with the words its Agent gave, and the way to the Game viewer. A
 * finished Game shows its end and its result.
 */
export function GamePreview({ gameId }: Readonly<{ gameId: string }>): ReactElement {
  const game = useGame(gameId)
  // A failed poll keeps the data it had: keep showing it, the next poll may succeed.
  if (game.data) return <Preview game={game.data} />
  if (game.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm">
        <p>{`The Game could not be loaded: ${game.error.message}`}</p>
        <Button variant="secondary" onClick={() => void game.refetch()}>
          Try again
        </Button>
      </div>
    )
  }
  return (
    <p role="status" className="text-sm text-muted-foreground">
      Loading the Game…
    </p>
  )
}

function Preview({ game }: Readonly<{ game: Game }>): ReactElement {
  const moves = replayGame(game)
  const live = isGameLive(game)
  // Home is an ordinary page: ← / → stay the browser's.
  const { playback, behind } = usePlayback(game.turns, live, { arrowKeys: false })
  const shownTurns = game.turns.slice(0, lastShownTurn(playback) + 1)
  const shown = shownTurns.at(-1)
  const lastMove = shownTurns.findLast((turn) => turn.outcome === 'move')
  // Its Message says it best; a reasoning Model may have returned only its Reasoning.
  const words = shown && turnWords(shown, asksForExplanation(game, shown.color)).at(-1)
  const over = !live && behind === 0
  const turnsBehind = `${behind} ${behind === 1 ? 'Turn' : 'Turns'} behind`

  return (
    <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="flex min-w-0 flex-col items-start gap-4">
        <p className="text-sm font-semibold tabular-nums">
          {over
            ? 'Latest result'
            : live
              ? `Live now${behind > 0 ? ` · ${turnsBehind}` : ''}`
              : `The Game is over · showing its last Turns, ${turnsBehind}`}
        </p>
        {/* Two lines high during a Game, so the text below does not move as the Agents take turns. */}
        <h2
          className={cn('text-3xl font-bold tracking-tight wrap-anywhere', !over && 'min-h-[2lh]')}
        >
          {over ? resultHeadline(game) : liveHeadline(game, playback, behind)}
        </h2>
        <p className="text-sm wrap-anywhere text-muted-foreground">
          {`${agentName(game.white_agent)} (White) vs ${agentName(game.black_agent)} (Black)`}
        </p>
        {over && game.status === 'finished' && (
          <p className="text-sm">{`${gameState(game)} · ${formatDateTime(game.finished_at)}`}</p>
        )}
        {lastMove && (
          <p className="text-sm wrap-anywhere">
            {`Last Move: ${moveLabel(lastMove)} by ${sideLabel(game, lastMove.color)}`}
          </p>
        )}
        {shown && words && (
          <figure
            aria-label={`${words.label} from ${sideLabel(game, shown.color)} on ${moveLabel(shown)}`}
            className="flex max-w-prose flex-col gap-1 text-sm"
          >
            <figcaption className="text-muted-foreground">
              {`${words.label} from ${sideLabel(game, shown.color)} on ${moveLabel(shown)}`}
            </figcaption>
            <blockquote className="line-clamp-4 text-base wrap-anywhere">{words.text}</blockquote>
          </figure>
        )}
        <div className="flex flex-wrap gap-2">
          <Link to={`/games/${game.id}`} className={buttonVariants({ variant: 'default' })}>
            {live ? 'Watch the Game' : 'See the Game'}
          </Link>
          <Link
            to={`/experiments/${game.experiment_id}`}
            className={buttonVariants({ variant: 'outline' })}
          >
            See the Experiment
          </Link>
        </div>
      </div>
      <div className="w-full max-w-76 max-lg:order-first">
        <PlaybackBoard game={game} moves={moves} playback={playback} frame="home" />
      </div>
    </div>
  )
}

/** How a Game that is over ended, by its winner's name. */
function resultHeadline(game: Game): string {
  if (game.status !== 'finished') return gameState(game)
  const winner = winningSide(game.result)
  return winner === null ? 'The Game was drawn' : `${sideLabel(game, winner)} won`
}

/** Who is thinking at this point of the playback, or what the Turn just shown did. */
function liveHeadline(game: Game, playback: Playback, behind: number): string {
  const focus = game.turns[playback.turn]
  if (focus && !isTurnComplete(playback)) return `${sideLabel(game, focus.color)} is thinking…`
  const inProgress = behind === 0 && playback.phase.kind !== 'move' ? liveTurn(game) : null
  if (inProgress) return `${sideLabel(game, inProgress.color)} is thinking…`
  if (!focus) return gameState(game)
  return `${sideLabel(game, focus.color)} ${
    focus.outcome === 'move' ? `played ${focus.move_san}` : 'ended the Game without a Move'
  }`
}
