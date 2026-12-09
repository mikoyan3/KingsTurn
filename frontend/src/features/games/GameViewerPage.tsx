import { useEffect, useId, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { useExperiments } from '@/features/experiments'
import { useEvaluationSets, type EvaluationSet } from './api/evaluations.ts'
import { isGameLive, useGame, type Game } from './api/games.ts'
import { GameBoard } from './components/GameBoard.tsx'
import { GameSummary } from './components/GameSummary.tsx'
import { MoveList } from './components/MoveList.tsx'
import { TurnTrace } from './components/TurnTrace.tsx'
import { WinningChancesGraph } from './components/WinningChancesGraph.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { Switch } from '@/shared/ui/switch.tsx'
import { formatDateTime, formatNumber } from '@/shared/lib/format.ts'
import { moveLabel, replayGame, uciSquares } from './replay.ts'
import { toolCallSummary } from './toolCalls.ts'

/** Watch and replay one Game, with the trace of each Turn (product design §3–4). */
export function GameViewerPage() {
  const { gameId = '' } = useParams()
  const game = useGame(gameId)

  // A failed poll keeps the data it had: keep showing it, the next poll may succeed.
  if (game.data) return <GameViewer key={game.data.id} game={game.data} />
  if (game.isError) return <Page title="Game">Could not load the Game: {game.error.message}</Page>
  return <Page title="Game">Loading the Game…</Page>
}

function GameViewer({ game }: { game: Game }) {
  const moves = useMemo(() => replayGame(game), [game])
  // `null` follows the latest Turn, so a running Game stays on its newest move.
  const [pinned, setPinned] = useState<number | null>(null)
  const selected = pinned ?? moves.length - 1
  const move = moves[selected]
  // Selecting the newest move goes back to following it, so new Turns keep it in view.
  const select = (index: number) => setPinned(index >= moves.length - 1 ? null : index)
  const budget = useTurnBudget(game.experiment_id, move?.turn.agent_id)
  const evaluationSets = useEvaluationSets(game.id, game.status === 'finished')
  const sets = evaluationSets.data ?? []
  // `null` shows the newest set, so one the worker adds later is shown when it arrives.
  const [chosenSet, setChosenSet] = useState<string | null>(null)
  const evaluationSet: EvaluationSet | undefined =
    sets.find((candidate) => candidate.id === chosenSet) ?? sets.at(-1)
  const classes = useMemo(
    () => new Map(evaluationSet?.moves.map((judged) => [judged.ply, judged.move_class])),
    [evaluationSet],
  )
  const labels = useMemo(
    () => new Map(moves.map(({ turn }) => [turn.ply, moveLabel(turn)])),
    [moves],
  )
  // Off by default: the researcher should not read the Game through the Engine (product design §4).
  const [showBestMove, setShowBestMove] = useState(false)
  const bestMoveSwitchId = useId()
  const judged = evaluationSet?.moves.find((candidate) => candidate.ply === move?.turn.ply)
  const bestMove = showBestMove && judged ? uciSquares(judged.best_move_uci) : null
  const selectPly = (ply: number) => select(moves.findIndex(({ turn }) => turn.ply === ply))

  // ← / → step through the Game from anywhere on the screen, except while typing in a field.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || isTextField(event.target)) return
      const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
      if (step === 0 || moves.length === 0) return
      event.preventDefault()
      select(Math.min(Math.max(selected + step, 0), moves.length - 1))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <Page title={`${game.white_agent.name} vs ${game.black_agent.name}`}>
      <GameSummary
        game={game}
        evaluationSet={evaluationSet}
        evaluationSetsError={evaluationSets.error}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
        {/* Announces the selected move, so stepping with ← / → is heard, not only seen. */}
        <p aria-live="polite" className="sr-only">
          {move ? `Showing move ${moveLabel(move.turn)}` : ''}
        </p>
        <div className="flex flex-col gap-3">
          <GameBoard
            fen={move?.fen ?? game.start_fen}
            lastMove={move?.lastMove ?? null}
            ghostArrows={move?.ghostArrows ?? []}
            bestMove={bestMove}
          />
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
          <MoveList moves={moves} selected={selected} onSelect={select} classes={classes} />
          {evaluationSet && (
            <WinningChancesGraph
              evaluationSet={evaluationSet}
              labels={labels}
              selectedPly={move?.turn.ply}
              onSelect={selectPly}
            />
          )}
          {isGameLive(game.status) && <ThinkingIndicator game={game} />}
          {move ? (
            <TurnTrace turn={move.turn} budget={budget} />
          ) : (
            <p className="text-muted-foreground">No Turn has been played yet.</p>
          )}
        </div>
      </div>
    </Page>
  )
}

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

/** The Turn budget of the Agent who played a Turn, once the Experiments have loaded. */
function useTurnBudget(experimentId: string, agentId: string | undefined) {
  const experiments = useExperiments()
  return experiments.data
    ?.find((experiment) => experiment.id === experimentId)
    ?.agents.find((agent) => agent.id === agentId)?.harness_version.turn_budget
}

/**
 * Who is to move in a running Game, and the tool calls of the Turn in progress so far (#123), as
 * the API serves them in `turn_in_progress` on every poll.
 */
function ThinkingIndicator({ game }: { game: Game }) {
  const labelId = useId()
  // Turns alternate from the side to move in the start position (the FEN's second field).
  const whiteStarts = game.start_fen.split(' ')[1] !== 'b'
  const whiteToMove = (game.turns.length % 2 === 0) === whiteStarts
  const agent = whiteToMove ? game.white_agent : game.black_agent
  const toolCalls = game.turn_in_progress?.tool_calls ?? []
  return (
    <div role="status" aria-labelledby={labelId} className="text-sm text-muted-foreground">
      <p id={labelId}>
        {game.status === 'queued'
          ? 'Waiting for the Game to start…'
          : `${agent.name} (${whiteToMove ? 'White' : 'Black'}) is thinking…`}
      </p>
      {toolCalls.length > 0 && (
        <ol aria-label="Tool calls so far" className="mt-1 list-decimal pl-5">
          {toolCalls.map((call) => (
            <li key={call.sequence}>{toolCallSummary(call)}</li>
          ))}
        </ol>
      )}
    </div>
  )
}
