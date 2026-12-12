import { useId, useState, type ReactElement } from 'react'
import { useParams } from 'react-router'
import { useExperiments } from '@/features/experiments'
import { useEvaluationSets, type EvaluationSet } from './api/evaluations.ts'
import { isGameLive, type Game } from './api/game.ts'
import { gamePgnUrl, useGame } from './api/games.ts'
import { AgentPanel } from './components/AgentPanel.tsx'
import { DetailsDrawer } from './components/DetailsDrawer.tsx'
import { GameBoard } from './components/GameBoard.tsx'
import { GameSummary } from './components/GameSummary.tsx'
import { MoveList } from './components/MoveList.tsx'
import { Scoreboard } from './components/Scoreboard.tsx'
import { TurnStrip } from './components/TurnStrip.tsx'
import { TurnTrace } from './components/TurnTrace.tsx'
import { Verdict } from './components/Verdict.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { Button, buttonVariants } from '@/shared/ui/button.tsx'
import { Switch } from '@/shared/ui/switch.tsx'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible.tsx'
import { ChevronRight } from 'lucide-react'
import { formatDateTime, formatNumber } from '@/shared/lib/format.ts'
import { cn } from '@/shared/lib/utils.ts'
import { PlaybackControls } from './components/PlaybackControls.tsx'
import { ThinkingStatus, TurnDecision, TurnStatement } from './components/TurnStatus.tsx'
import { turnWords } from './steps.ts'
import { agentColour, liveTurn, sideLabel, thinkingMs, type Side } from './turnFacts.ts'
import { isTurnComplete, lastShownTurn } from './playback.ts'
import { attemptArrow, moveLabel, replayGame, uciSquares } from './replay.ts'
import { usePlayback } from './usePlayback.ts'
import { useReducedMotion } from './useReducedMotion.ts'

/** Watch and replay one Game, with the trace of each Turn (product design §3–4). */
export function GameViewerPage(): ReactElement {
  const { gameId = '' } = useParams()
  const game = useGame(gameId)

  // A failed poll keeps the data it had: keep showing it, the next poll may succeed.
  if (game.data) return <GameViewer key={game.data.id} game={game.data} />
  if (game.isError) return <Page title="Game">Could not load the Game: {game.error.message}</Page>
  return <Page title="Game">Loading the Game…</Page>
}

function GameViewer({ game }: Readonly<{ game: Game }>) {
  const moves = replayGame(game)
  const live = isGameLive(game)
  const controls = usePlayback(game.turns, live)
  const { playback } = controls
  const focus = moves[playback.turn]
  const complete = isTurnComplete(playback)
  const shownIndex = lastShownTurn(playback)
  const shown = moves[shownIndex]
  // The verdict takes the strip's place once the playback has shown the Game's end, and stays while
  // the reader steps back from there.
  const [endSeen, setEndSeen] = useState(false)
  if (!endSeen && game.status === 'finished' && controls.behind === 0) setEndSeen(true)
  const [place, setPlace] = useState<'verdict' | 'turns' | null>(null)
  const showVerdict = (place ?? (endSeen ? 'verdict' : 'turns')) === 'verdict'
  const reducedMotion = useReducedMotion()
  const experiments = useExperiments()
  const agents = experiments.data?.find(({ id }) => id === game.experiment_id)?.agents
  const evaluationSets = useEvaluationSets(game.id, game.status === 'finished')
  const sets = evaluationSets.data ?? []
  // `null` shows the newest set, so one the worker adds later is shown when it arrives.
  const [chosenSet, setChosenSet] = useState<string | null>(null)
  const evaluationSet: EvaluationSet | undefined =
    sets.find((candidate) => candidate.id === chosenSet) ?? sets.at(-1)
  const classes = new Map(evaluationSet?.moves.map((judged) => [judged.ply, judged.move_class]))
  const labels = new Map(moves.map(({ turn }) => [turn.ply, moveLabel(turn)]))
  // Off by default: the researcher should not read the Game through the Engine (product design §4).
  const [showBestMove, setShowBestMove] = useState(false)
  const bestMoveSwitchId = useId()
  // Stays open while stepping through Turns, so the raw trace can be followed Turn by Turn.
  const [technicalOpen, setTechnicalOpen] = useState(false)
  const judged = complete
    ? evaluationSet?.moves.find((candidate) => candidate.ply === focus?.turn.ply)
    : undefined
  const bestMove = showBestMove && judged ? uciSquares(judged.best_move_uci) : null

  // While a Turn is played, its tool calls appear one step at a time and all stay for its reason; an
  // Illegal move attempt is a red arrow during its own step only.
  const playing = !complete && focus ? focus.turn : undefined
  const { phase } = playback
  const stepsShown =
    phase.kind === 'step' ? phase.shown : phase.kind === 'reason' ? Number.POSITIVE_INFINITY : 0
  const currentStep = phase.kind === 'step' ? playing?.tool_calls[phase.shown - 1] : undefined
  const stepArrow = playing && currentStep ? attemptArrow(playing, currentStep) : null
  // The Turn in progress is shown once the playback has caught up, so live really is live.
  const inProgress = controls.behind === 0 ? liveTurn(game) : null

  /** One Agent's panel: the Turn it is thinking about, else its last Turn shown on the board. */
  const agentPanel = (side: Side, className: string) => {
    const replayed = playing?.color === side ? playing : undefined
    const current = inProgress?.color === side ? inProgress : undefined
    const last = game.turns.slice(0, shownIndex + 1).findLast((turn) => turn.color === side)
    return (
      <AgentPanel
        game={game}
        side={side}
        thinking={replayed !== undefined || current !== undefined}
        turnPly={replayed?.ply ?? (current ? game.turns.length + 1 : last?.ply)}
        className={className}
      >
        {replayed ? (
          <ThinkingStatus
            who={sideLabel(game, side)}
            words={phase.kind === 'reason' ? turnWords(replayed) : []}
            toolCalls={replayed.tool_calls.slice(0, stepsShown)}
            realMs={thinkingMs(replayed)}
          />
        ) : current ? (
          <ThinkingStatus who={sideLabel(game, side)} toolCalls={current.toolCalls} />
        ) : last ? (
          <>
            <TurnStatement game={game} turn={last} />
            <TurnDecision game={game} turn={last} />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Has not played yet.</p>
        )}
      </AgentPanel>
    )
  }

  return (
    <section data-fit-screen className="flex flex-col gap-3 fit:h-full">
      <h1 className="sr-only">{`${game.white_agent.name} vs ${game.black_agent.name}`}</h1>
      <Scoreboard game={game} agents={agents} />
      {/* Announces the chosen move, so stepping with ← / → is heard, not only seen. Silent while
          the playback runs, so a screen reader is not flooded with every Turn. */}
      <p aria-live="polite" className="sr-only">
        {complete && focus && !playback.playing ? `Showing move ${moveLabel(focus.turn)}` : ''}
      </p>
      {/* A narrow window stacks these in source order: board, controls and strip, Agents. A window the
          screen fits in (`fit`) puts the board between the Agents, as large as the height allows. */}
      <div className="grid min-h-0 grid-cols-2 gap-3 max-sm:grid-cols-1 fit:flex-1 fit:grid-cols-[minmax(15rem,1fr)_min(46vw,calc(100svh_-_20.5rem))_minmax(15rem,1fr)] fit:grid-rows-[minmax(0,1fr)_auto]">
        <div className="col-span-full flex items-center justify-center fit:col-span-1 fit:col-start-2 fit:row-start-1 fit:[container-type:size]">
          <div className="w-full max-w-[32rem] fit:w-[min(100cqw,100cqh)] fit:max-w-none">
            <GameBoard
              fen={shown?.fen ?? game.start_fen}
              lastMove={shown?.lastMove ?? null}
              ghostArrows={complete ? (focus?.ghostArrows ?? []) : stepArrow ? [stepArrow] : []}
              bestMove={bestMove}
              moveMark={
                shown?.lastMove
                  ? {
                      ...shown.lastMove,
                      colour: agentColour(game, shown.turn.color),
                      piece: shown.movedPiece,
                      animate: complete && playback.phase.kind === 'move',
                      speed: playback.speed,
                    }
                  : null
              }
              reducedMotion={reducedMotion}
            />
          </div>
        </div>
        <div className="glass-panel col-span-full flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3 lg:flex-nowrap fit:row-start-2">
          {/* A fixed width, so the strip does not move when "n Turns behind" comes and goes. */}
          <div className="lg:w-84 lg:shrink-0">
            <PlaybackControls controls={controls} live={live} />
          </div>
          <div className="min-w-0 flex-1 basis-full lg:basis-0">
            {game.status === 'finished' && showVerdict ? (
              <Verdict
                game={game}
                evaluationSet={evaluationSet}
                loading={evaluationSets.isPending}
                error={evaluationSets.error}
                onRetry={() => void evaluationSets.refetch()}
                labels={labels}
                selectedPly={complete ? focus?.turn.ply : undefined}
                onSelect={controls.choosePly}
              />
            ) : (
              <TurnStrip game={game} selected={playback.turn} onSelect={controls.choose} />
            )}
          </div>
          <div className="flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
            {game.status === 'finished' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPlace(showVerdict ? 'turns' : 'verdict')
                }}
              >
                {showVerdict ? 'Show every Turn' : 'Show the verdict'}
              </Button>
            )}
            <DetailsDrawer>
              <MoveList
                moves={moves}
                selected={playback.turn}
                onSelect={controls.choose}
                classes={classes}
              />
              {evaluationSet && (
                <>
                  <label htmlFor={bestMoveSwitchId} className="flex items-center gap-2 text-sm">
                    <Switch
                      id={bestMoveSwitchId}
                      checked={showBestMove}
                      onCheckedChange={setShowBestMove}
                    />
                    Referee&apos;s best move
                  </label>
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="text-muted-foreground">Evaluation set</span>
                    <select
                      value={evaluationSet.id}
                      onChange={(event) => setChosenSet(event.target.value)}
                      className="h-8 rounded-md border bg-background px-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      {[...sets].reverse().map((set) => (
                        <option key={set.id} value={set.id}>
                          {formatDateTime(set.evaluated_at)} · {set.engine} ·{' '}
                          {formatNumber(set.settings.nodes)} nodes
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <GameSummary
                game={game}
                evaluationSet={evaluationSet}
                evaluationSetsError={evaluationSets.error}
              />
              {shown && (
                <Collapsible open={technicalOpen} onOpenChange={setTechnicalOpen}>
                  <CollapsibleTrigger className="group flex items-center gap-1 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
                    />
                    {`Technical details of ${moveLabel(shown.turn)}`}
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-3">
                    <TurnTrace
                      turn={shown.turn}
                      budget={
                        agents?.find(({ id }) => id === shown.turn.agent_id)?.harness_version
                          .turn_budget
                      }
                    />
                  </CollapsibleContent>
                </Collapsible>
              )}
              <a
                href={gamePgnUrl(game.id)}
                download
                className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'self-start')}
              >
                Download PGN
              </a>
            </DetailsDrawer>
          </div>
        </div>
        {agentPanel('white', 'fit:col-start-1 fit:row-start-1 fit:h-auto')}
        {agentPanel('black', 'fit:col-start-3 fit:row-start-1 fit:h-auto')}
      </div>
    </section>
  )
}
