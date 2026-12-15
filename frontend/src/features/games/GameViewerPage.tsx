import { useId, useState, type ReactElement } from 'react'
import { useParams } from 'react-router'
import { useExperiments } from '@/features/experiments'
import { useEvaluationSets, type EvaluationSet } from './api/evaluations.ts'
import { isGameLive, type Game, type Turn } from './api/game.ts'
import { gamePgnUrl, useGame } from './api/games.ts'
import { AgentPanel } from './components/AgentPanel.tsx'
import { DetailsDrawer } from './components/DetailsDrawer.tsx'
import { Disclosure } from './components/Disclosure.tsx'
import { GameSummary } from './components/GameSummary.tsx'
import { MoveClassKey } from './components/MoveClassKey.tsx'
import { MoveList } from './components/MoveList.tsx'
import { Scoreboard } from './components/Scoreboard.tsx'
import { TurnStrip } from './components/TurnStrip.tsx'
import { TurnTrace } from './components/TurnTrace.tsx'
import { Verdict } from './components/Verdict.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { Button, buttonVariants } from '@/shared/ui/button.tsx'
import { Switch } from '@/shared/ui/switch.tsx'
import { formatDateTime, formatNumber } from '@/shared/lib/format.ts'
import { cn } from '@/shared/lib/utils.ts'
import { useGlowLean } from '@/shared/lib/glowLean.ts'
import { useMotionClass } from '@/shared/lib/useMotionClass.ts'
import { PlaybackBoard } from './components/PlaybackBoard.tsx'
import { PlaybackControls } from './components/PlaybackControls.tsx'
import { PlayedTurn, ThinkingStatus } from './components/TurnStatus.tsx'
import { turnWords } from './steps.ts'
import {
  agentColour,
  asksForExplanation,
  glowToward,
  liveTurn,
  sideOf,
  sideShortName,
  thinkingMs,
  type Side,
} from './turnFacts.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import { isTurnComplete, lastShownTurn, nextThinker } from './playback.ts'
import { moveLabel, moveNumber, replayGame, turnText, uciSquares } from './replay.ts'
import { usePlayback } from './usePlayback.ts'
import { agentName } from '@/shared/lib/modelNames.ts'

/** Watch and replay one Game, with the trace of each Turn (product design §3–4). */
export function GameViewerPage(): ReactElement {
  const { gameId = '' } = useParams()
  const game = useGame(gameId)

  // A failed poll keeps the data it had: keep showing it, the next poll may succeed.
  if (game.data) return <GameViewer key={game.data.id} game={game.data} />
  if (game.isError) return <Page title="Game">Could not load the game: {game.error.message}</Page>
  return <Page title="Game">Loading the game…</Page>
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
  const refereeHeadingId = useId()
  // Stays open while stepping through Turns, so the raw trace can be followed Turn by Turn.
  const [technicalOpen, setTechnicalOpen] = useState(false)
  const judged = complete
    ? evaluationSet?.moves.find((candidate) => candidate.ply === focus?.turn.ply)
    : undefined
  const bestMove = showBestMove && judged ? uciSquares(judged.best_move_uci) : null
  const riseIn = useMotionClass('rise-in-children')
  const panelRiseIn = useMotionClass('rise-in')

  // While a Turn is played, its tool calls appear one step at a time and all stay for its reason.
  const playing = !complete && focus ? focus.turn : undefined
  const { phase } = playback
  const stepsShown =
    phase.kind === 'step' ? phase.shown : phase.kind === 'reason' ? Number.POSITIVE_INFINITY : 0
  // The Turn in progress is shown once the playback has caught up, so live really is live.
  const inProgress = controls.behind === 0 ? liveTurn(game) : null

  /** One Agent's panel: the Turn it is thinking about, else its last Turn shown on the board. */
  const agentPanel = (side: Side, className: string) => {
    const replayed = playing?.color === side ? playing : undefined
    const current = inProgress?.color === side ? inProgress : undefined
    const last = game.turns.slice(0, shownIndex + 1).findLast((turn) => turn.color === side)
    const colour = agentColour(game, side)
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
            ply={replayed.ply}
            colour={colour}
            words={
              phase.kind === 'reason'
                ? turnWords(replayed, asksForExplanation(game, replayed.color))
                : []
            }
            toolCalls={replayed.tool_calls.slice(0, stepsShown)}
            realMs={phase.kind === 'reason' ? thinkingMs(replayed) : undefined}
          />
        ) : current ? (
          <ThinkingStatus
            ply={game.turns.length + 1}
            colour={colour}
            toolCalls={current.toolCalls}
          />
        ) : last ? (
          <PlayedTurn game={game} turn={last} />
        ) : (
          <p className="text-sm text-muted-foreground">Waiting for its first turn</p>
        )}
      </AgentPanel>
    )
  }
  const thinker = playing?.color ?? inProgress?.color
  const thinkingSide = thinker === undefined ? null : sideOf(thinker)
  // While a Move is drawn the glows already lean toward the side about to think, as in Final mix.
  useGlowLean(glowToward(thinker ?? nextThinker(playback, game.turns)))

  return (
    <section
      data-fit-screen
      className={cn('flex flex-col gap-5 fit:h-full [@media(max-height:800px)]:gap-3', riseIn)}
    >
      <h1 className="sr-only">{`${agentName(game.white_agent)} vs ${agentName(game.black_agent)}`}</h1>
      <Scoreboard game={game} agents={agents} thinking={thinkingSide} />
      {/* Announces the chosen move, so stepping with ← / → is heard, not only seen. Silent while
          the playback runs, so a screen reader is not flooded with every Turn. */}
      <p aria-live="polite" className="sr-only">
        {complete && focus && !playback.playing ? `Showing move ${moveLabel(focus.turn)}` : ''}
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
              bestMove={bestMove}
              frame="viewer"
            />
          </div>
        </div>
        {/* Final mix's dock: 144px high, so the board and the panels do not move when the strip
            and the verdict change places (#245). */}
        <div className="glass-panel col-span-full flex flex-wrap items-center gap-x-6 gap-y-3 rounded-3xl px-5.5 py-2.5 lg:flex-nowrap fit:row-start-2 fit:h-36">
          {/* A fixed width, so the strip does not move when the words above the controls change. */}
          <div className="flex flex-col gap-3 lg:w-84 lg:shrink-0">
            <div className="leading-[1.35]">
              <p className="text-sm font-bold">{callLine(game, shown?.turn)}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {lag(live, controls.behind)}
              </p>
            </div>
            <PlaybackControls controls={controls} live={live} />
          </div>
          <div className="flex min-h-24 min-w-0 flex-1 basis-full flex-col justify-center lg:basis-0">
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
                {showVerdict ? 'Show every turn' : 'Show the verdict'}
              </Button>
            )}
            <DetailsDrawer>
              <div className="flex flex-col gap-3">
                <MoveList
                  moves={moves}
                  selected={playback.turn}
                  onSelect={controls.choose}
                  classes={classes}
                />
                {evaluationSet ? (
                  <MoveClassKey />
                ) : (
                  <p className="text-xs text-muted-foreground">
                    The referee marks good and bad moves when the game is over.
                  </p>
                )}
              </div>
              {shown && (
                <Disclosure
                  title={`Technical details of ${turnText(shown.turn)}`}
                  open={technicalOpen}
                  onOpenChange={setTechnicalOpen}
                >
                  <TurnTrace
                    turn={shown.turn}
                    budget={
                      agents?.find(({ id }) => id === shown.turn.agent_id)?.harness_version
                        .turn_budget
                    }
                  />
                </Disclosure>
              )}
              {evaluationSet && (
                <div
                  role="group"
                  aria-labelledby={refereeHeadingId}
                  className="flex flex-col gap-3"
                >
                  <h3 id={refereeHeadingId} className="text-sm font-medium text-muted-foreground">
                    Referee
                  </h3>
                  <label htmlFor={bestMoveSwitchId} className="flex items-center gap-2 text-sm">
                    <Switch
                      id={bestMoveSwitchId}
                      checked={showBestMove}
                      onCheckedChange={setShowBestMove}
                    />
                    Show the best move
                  </label>
                  {/* Most Games have one Evaluation set: a choice of one would be noise (§33.8). */}
                  {sets.length > 1 && (
                    <label className="flex flex-col gap-1 text-sm">
                      <span className="text-muted-foreground">Evaluation set</span>
                      <select
                        value={evaluationSet.id}
                        onChange={(event) => setChosenSet(event.target.value)}
                        className="h-8 rounded-md border bg-background px-2 focus-outline"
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
                </div>
              )}
              <Disclosure title="Game summary">
                <GameSummary
                  game={game}
                  evaluationSet={evaluationSet}
                  evaluationSetsError={evaluationSets.error}
                />
              </Disclosure>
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
        {/* Final mix lets the Agent panels rise in once more, after the blocks around them. */}
        {agentPanel(
          'white',
          cn(PANEL_SIZE, 'fit:col-start-1', panelRiseIn, panelRiseIn && WHITE_PANEL_DELAY),
        )}
        {agentPanel(
          'black',
          cn(PANEL_SIZE, 'fit:col-start-3', panelRiseIn, panelRiseIn && BLACK_PANEL_DELAY),
        )}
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

/** "Move 7: Llama plays Qe7": the Move on the board and who played it. */
function callLine(game: Game, turn: Turn | undefined): string {
  if (!turn) return 'The game begins'
  const who = sideShortName(game, turn.color)
  const move = `Move ${String(moveNumber(turn.ply))}`
  switch (turn.outcome) {
    case 'move':
      return `${move}: ${who} plays ${turn.move_san}`
    case 'forfeit':
      return `${move}: ${who} forfeits`
    case 'aborted':
      return `${move}: ${who}’s turn was aborted`
    default:
      return unreachable(turn)
  }
}

/** How far the playback is behind the real Game, or that the Game is over. */
function lag(live: boolean, behind: number): string {
  if (!live) return 'Game over'
  if (behind === 0) return 'Live'
  return `${String(behind)} ${behind === 1 ? 'turn' : 'turns'} behind the real game`
}
