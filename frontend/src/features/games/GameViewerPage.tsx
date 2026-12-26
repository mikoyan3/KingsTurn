import type { ReactElement } from 'react'
import { useParams } from 'react-router'
import { useExperiments } from '@/features/experiments'
import { LoadError } from '@/shared/components/LoadError.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { useGlowLean } from '@/shared/lib/glowLean.ts'
import { agentName } from '@/shared/lib/modelNames.ts'
import { useMotionClass } from '@/shared/lib/useMotionClass.ts'
import { cn } from '@/shared/lib/utils.ts'
import { isGameLive, type Game } from './api/game.ts'
import { useGame } from './api/games.ts'
import { GameDetails } from './components/GameDetails.tsx'
import { GameScoreboard } from './components/GameScoreboard.tsx'
import { PlaybackBoard } from './components/PlaybackBoard.tsx'
import { PlaybackDock } from './components/PlaybackDock.tsx'
import { SidePanel } from './components/SidePanel.tsx'
import { isTurnComplete, nextThinker, turnBeingPlayed } from './playback.ts'
import { moveLabel, replayGame } from './replay.ts'
import { glowToward, liveTurn, sideOf } from './turnFacts.ts'
import { usePlayback } from './usePlayback.ts'
import { useRefereeView } from './useRefereeView.ts'

/** Watch and replay one Game, with the trace of each Turn (product design §3–4). */
export function GameViewerPage(): ReactElement {
  const { gameId = '' } = useParams()
  const game = useGame(gameId)

  // A failed poll keeps the data it had: keep showing it, the next poll may succeed.
  if (game.data) return <GameViewer key={game.data.id} game={game.data} />
  if (game.isError) {
    return (
      <Page title="Game">
        <LoadError what="The game" reason={game.error.message} />
      </Page>
    )
  }
  return (
    <Page title="Game">
      <p role="status" className="text-sm text-muted-foreground">
        Loading the game…
      </p>
    </Page>
  )
}

function GameViewer({ game }: Readonly<{ game: Game }>) {
  const moves = replayGame(game)
  const controls = usePlayback(game.turns, isGameLive(game))
  const { playback } = controls
  const experiments = useExperiments()
  const agents = experiments.data?.find(({ id }) => id === game.experiment_id)?.agents
  const referee = useRefereeView(game)
  const riseIn = useMotionClass('rise-in-children')
  const panelRiseIn = useMotionClass('rise-in')
  /** The Turn in focus, once the board shows it complete. */
  const selected = isTurnComplete(playback) ? game.turns[playback.turn] : undefined
  // The Turn in progress is shown once the playback has caught up, so live really is live.
  const inProgress = controls.behind === 0 ? liveTurn(game) : null
  const thinker = turnBeingPlayed(playback, game.turns)?.color ?? inProgress?.color
  // While a Move is drawn the glows already lean toward the side about to think, as in Final mix.
  useGlowLean(glowToward(thinker ?? nextThinker(playback, game.turns)))
  const panelClass = (column: string, delay: string) =>
    cn(PANEL_SIZE, column, panelRiseIn, panelRiseIn && delay)

  return (
    <section
      data-fit-screen
      className={cn('flex flex-col gap-5 fit:h-full [@media(max-height:800px)]:gap-3', riseIn)}
    >
      <h1 className="sr-only">{`${agentName(game.white_agent)} vs ${agentName(game.black_agent)}`}</h1>
      <GameScoreboard
        game={game}
        agents={agents}
        thinking={thinker === undefined ? null : sideOf(thinker)}
      />
      {/* Announces the chosen move, so stepping with ← / → is heard, not only seen. Silent while
          the playback runs, so a screen reader is not flooded with every Turn. */}
      <p aria-live="polite" className="sr-only">
        {selected && !playback.playing ? `Showing move ${moveLabel(selected)}` : ''}
      </p>
      {/* A narrow window stacks these in source order: board, controls and strip, Agents. A window the
          screen fits in (`fit`) puts the board between the Agents, as large as the height allows. */}
      {/* Final mix's grid (#254): the board between the Agents, as large as the height allows, and
          the dock across the foot. The board's column is the height left over by the bar, the
          scoreboard, the gaps, the dock and the footer (24rem; 21rem under 800px tall, where the
          scoreboard is 72px and the gaps 12px), so the panels get the rest of the width. */}
      <div className="grid min-h-0 grid-cols-2 gap-5 max-sm:grid-cols-1 [@media(max-height:800px)]:gap-3 fit:flex-1 fit:grid-cols-[minmax(250px,1fr)_min(46vw,calc(100svh_-_24rem))_minmax(250px,1fr)] fit:[@media(max-height:800px)]:grid-cols-[minmax(250px,1fr)_min(46vw,calc(100svh_-_21rem))_minmax(250px,1fr)] fit:grid-rows-[minmax(0,1fr)_auto]">
        <div className="col-span-full flex items-center justify-center fit:col-span-1 fit:col-start-2 fit:row-start-1 fit:[container-type:size]">
          <div className="w-full max-w-[32rem] fit:w-[min(100cqw,100cqh)] fit:max-w-none">
            <PlaybackBoard
              game={game}
              moves={moves}
              playback={playback}
              bestMove={referee.bestMoveAt(selected?.ply)}
              frame="viewer"
            />
          </div>
        </div>
        <PlaybackDock game={game} controls={controls} referee={referee}>
          <GameDetails
            game={game}
            moves={moves}
            controls={controls}
            agents={agents}
            referee={referee}
          />
        </PlaybackDock>
        {/* Final mix lets the Agent panels rise in once more, after the blocks around them. */}
        <SidePanel
          game={game}
          side="white"
          playback={playback}
          inProgress={inProgress}
          className={panelClass('fit:col-start-1', WHITE_PANEL_DELAY)}
        />
        <SidePanel
          game={game}
          side="black"
          playback={playback}
          inProgress={inProgress}
          className={panelClass('fit:col-start-3', BLACK_PANEL_DELAY)}
        />
      </div>
    </section>
  )
}

/**
 * Final mix's Agent panel: centred beside the board, at least the shorter of the row and 350px and
 * at most the row; in a narrow window a fixed height, so it does not jump while steps arrive.
 */
const PANEL_SIZE =
  'h-72 fit:row-start-1 fit:h-auto fit:max-h-full fit:min-h-[min(100%,350px)] fit:self-center'

/**
 * When the Agent panels rise in (#263): the fifth and sixth steps of the entrance's 35ms stagger
 * (`rise-in-children` in index.css), after the four blocks of the screen.
 */
const WHITE_PANEL_DELAY = '[--rise-in-delay:140ms]'
const BLACK_PANEL_DELAY = '[--rise-in-delay:175ms]'
