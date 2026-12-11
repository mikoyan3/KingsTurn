import { useId, useState, type ReactElement } from 'react'
import { useParams } from 'react-router'
import { useExperiments } from '@/features/experiments'
import { useEvaluationSets, type EvaluationSet } from './api/evaluations.ts'
import { isGameLive, type Game, type LiveGame } from './api/game.ts'
import { gamePgnUrl, useGame } from './api/games.ts'
import { GameBoard } from './components/GameBoard.tsx'
import { GameSummary } from './components/GameSummary.tsx'
import { MoveList } from './components/MoveList.tsx'
import { TurnTrace } from './components/TurnTrace.tsx'
import { WinningChancesGraph } from './components/WinningChancesGraph.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { buttonVariants } from '@/shared/ui/button.tsx'
import { Switch } from '@/shared/ui/switch.tsx'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible.tsx'
import { ChevronRight } from 'lucide-react'
import { formatDateTime, formatNumber } from '@/shared/lib/format.ts'
import { cn } from '@/shared/lib/utils.ts'
import { modelColour } from '@/shared/lib/modelColours.ts'
import { PlaybackControls } from './components/PlaybackControls.tsx'
import { ThinkingStatus, TurnDecision, TurnStatement } from './components/TurnStatus.tsx'
import { turnWords } from './steps.ts'
import { agentsBy, sideLabel, thinkingMs } from './turnFacts.ts'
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
  const shown = moves[lastShownTurn(playback)]
  const reducedMotion = useReducedMotion()
  const budget = useTurnBudget(game.experiment_id, shown?.turn.agent_id)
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

  return (
    <Page title={`${game.white_agent.name} vs ${game.black_agent.name}`}>
      <GameSummary
        game={game}
        evaluationSet={evaluationSet}
        evaluationSetsError={evaluationSets.error}
      />
      <a
        href={gamePgnUrl(game.id)}
        download
        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'self-start')}
      >
        Download PGN
      </a>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
        {/* Announces the chosen move, so stepping with ← / → is heard, not only seen. Silent while
            the playback runs, so a screen reader is not flooded with every Turn. */}
        <p aria-live="polite" className="sr-only">
          {complete && focus && !playback.playing ? `Showing move ${moveLabel(focus.turn)}` : ''}
        </p>
        <div className="flex flex-col gap-3">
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
          <PlaybackControls controls={controls} live={live} />
          {evaluationSet && (
            <label htmlFor={bestMoveSwitchId} className="flex items-center gap-2 text-sm">
              <Switch
                id={bestMoveSwitchId}
                checked={showBestMove}
                onCheckedChange={setShowBestMove}
              />
              Referee&apos;s best move
            </label>
          )}
        </div>
        <div className="flex flex-col gap-6">
          {evaluationSet && (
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
          )}
          <MoveList
            moves={moves}
            selected={playback.turn}
            onSelect={controls.choose}
            classes={classes}
          />
          {evaluationSet && (
            <WinningChancesGraph
              evaluationSet={evaluationSet}
              labels={labels}
              selectedPly={complete ? focus?.turn.ply : undefined}
              onSelect={controls.choosePly}
            />
          )}
          {playing ? (
            <ThinkingStatus
              who={sideLabel(game, playing.color)}
              words={phase.kind === 'reason' ? turnWords(playing) : []}
              toolCalls={playing.tool_calls.slice(0, stepsShown)}
              realMs={thinkingMs(playing)}
            />
          ) : (
            complete &&
            focus && (
              <>
                <TurnStatement game={game} turn={focus.turn} />
                <TurnDecision game={game} turn={focus.turn} />
              </>
            )
          )}
          {live && controls.behind === 0 && <LiveTurn game={game} />}
          {complete && focus ? (
            <Collapsible open={technicalOpen} onOpenChange={setTechnicalOpen}>
              <CollapsibleTrigger className="group flex items-center gap-1 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
                />
                Technical details
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-3">
                <TurnTrace turn={focus.turn} budget={budget} />
              </CollapsibleContent>
            </Collapsible>
          ) : (
            moves.length === 0 && (
              <p className="text-muted-foreground">No Turn has been played yet.</p>
            )
          )}
        </div>
      </div>
    </Page>
  )
}

/**
 * The colour of the Agent who plays `color`: its Model's colour, the lighter tint for the second
 * Agent of the same Model (by id, so it stays the same when the Agents swap sides).
 */
function agentColour(game: Game, color: string): string {
  const { agent, opponent } = agentsBy(game, color)
  return modelColour(agent.model, agent.model === opponent.model && agent.id > opponent.id)
}

/** The Turn budget of the Agent who played a Turn, once the Experiments have loaded. */
function useTurnBudget(experimentId: string, agentId: string | undefined) {
  const experiments = useExperiments()
  return experiments.data
    ?.find((experiment) => experiment.id === experimentId)
    ?.agents.find((agent) => agent.id === agentId)?.harness_version.turn_budget
}

/**
 * The Turn in progress of a running Game, as the API serves it in `turn_in_progress` on every poll
 * (#123); shown once the playback has caught up, so live really is live.
 */
function LiveTurn({ game }: Readonly<{ game: LiveGame }>) {
  if (game.status === 'queued') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Waiting for the Game to start…
      </p>
    )
  }
  // Turns alternate from the side to move in the start position (the FEN's second field).
  const whiteStarts = game.start_fen.split(' ')[1] !== 'b'
  const whiteToMove = (game.turns.length % 2 === 0) === whiteStarts
  return (
    <ThinkingStatus
      who={sideLabel(game, whiteToMove ? 'white' : 'black')}
      toolCalls={game.turn_in_progress?.tool_calls ?? []}
    />
  )
}
