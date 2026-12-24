import { lazy, Suspense, type ReactElement } from 'react'
import { nounFor } from '@/shared/lib/format.ts'
import { cn } from '@/shared/lib/utils.ts'
import { otherSide, type Side } from '@/shared/lib/side.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import { useCountedNumber } from '@/shared/lib/useCountedNumber.ts'
import { modelName } from '@/shared/lib/modelNames.ts'
import { Button } from '@/shared/ui/button.tsx'
import type { EvaluationSet } from '../api/evaluations.ts'
import type { Game } from '../api/game.ts'
import { agentColour, agentsBy, colourName, sideShortName, winningSide } from '../turnFacts.ts'
import { moveNumber } from '../replay.ts'
import { comparePlay, turningPoint, type JudgedMove } from '../verdict.ts'

// The chart library loads only once a verdict has a graph to draw: Home loads this feature for its
// board and must not download it (#225).
const WinningChancesGraph = lazy(() =>
  import('./WinningChancesGraph.tsx').then((module) => ({
    default: module.WinningChancesGraph,
  })),
)

type FinishedGame = Extract<Game, { status: 'finished' }>

/**
 * The place under the board once a Game has ended (product design §11, #213), in Final mix's look
 * (#254): the referee reviewing it, with how many Moves it checks (research design §33.7); then
 * "Referee's verdict", who played better, both Accuracies as whole numbers that count up, the
 * turning point, and the story of the Game beside them. A failed read is an error with a way to try
 * again, never "reviewing".
 */
export function Verdict({
  game,
  evaluationSet,
  loading,
  error,
  onRetry,
  labels,
  selectedPly,
  onSelect,
}: Readonly<{
  game: FinishedGame
  evaluationSet: EvaluationSet | undefined
  /** The first answer is still awaited, so it is not known whether the Referee is done. */
  loading: boolean
  error: Error | null
  onRetry: () => void
  /** The move list's label of each ply (`1… e5`). */
  labels: ReadonlyMap<number, string>
  selectedPly: number | undefined
  onSelect: (ply: number) => void
}>): ReactElement {
  const turning = evaluationSet ? turningPoint(evaluationSet) : null
  const failed = !evaluationSet && error !== null
  const judged = evaluationSet !== undefined && evaluationSet.moves.length > 0
  return (
    <section
      aria-label="Referee’s verdict"
      className="grid w-full grid-cols-[minmax(230px,auto)_minmax(0,1fr)] items-center gap-x-6.5 gap-y-3 max-sm:grid-cols-1"
    >
      <div className={cn('flex min-w-0 flex-col items-start gap-0.5', !judged && 'col-span-full')}>
        {/* Always on screen, so that a screen reader announces the verdict when it arrives. */}
        <div role="status">
          {evaluationSet ? (
            <>
              <p className="text-sm text-muted-foreground">Referee’s verdict</p>
              <h2 className="text-xl leading-tight font-semibold">
                {headline(game, evaluationSet.totals)}
              </h2>
              <Accuracies totals={evaluationSet.totals} />
            </>
          ) : (
            !failed && <Reviewing game={game} loading={loading} />
          )}
        </div>
        {failed && (
          <>
            <p role="alert" className="text-sm text-destructive">
              {`The verdict could not be loaded: ${error.message}`}
            </p>
            <Button variant="outline" size="sm" onClick={onRetry}>
              Try again
            </Button>
          </>
        )}
        {turning ? (
          <TurningPoint move={turning} words={turningWords(game, turning)} onSelect={onSelect} />
        ) : (
          judged && (
            <p className="text-sm text-muted-foreground">This game had no single turning point.</p>
          )
        )}
      </div>
      {judged && (
        <div className="min-w-0">
          {/* The graph's height while its code loads, so the verdict does not jump. */}
          <Suspense fallback={<div className="h-24" />}>
            <WinningChancesGraph
              evaluationSet={evaluationSet}
              labels={labels}
              turningPly={turning?.ply}
              turningColour={turning ? agentColour(game, turning.color) : undefined}
              ahead={{ white: aheadName(game, 'white'), black: aheadName(game, 'black') }}
              colours={{ white: agentColour(game, 'white'), black: agentColour(game, 'black') }}
              selectedPly={selectedPly}
              onSelect={onSelect}
            />
          </Suspense>
        </div>
      )}
    </section>
  )
}

/**
 * Final mix's waiting state: a spinner, and how many Moves the referee checks, which the Game
 * already says; there is no progress to count until the whole set is stored (research design §33.7).
 */
function Reviewing({ game, loading }: Readonly<{ game: FinishedGame; loading: boolean }>) {
  const moves = game.turns.filter((turn) => turn.outcome === 'move').length
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="size-6.5 shrink-0 animate-spin rounded-full border-3 border-foreground/20 border-t-foreground motion-reduce:animate-none"
      />
      {loading ? (
        <p className="text-lg font-medium">Loading the verdict…</p>
      ) : (
        <div>
          <h3 className="text-lg leading-tight font-semibold">The referee is reviewing the game</h3>
          <p className="text-sm text-muted-foreground">
            {`Checking ${String(moves)} ${nounFor(moves, 'move')}`}
          </p>
        </div>
      )}
    </div>
  )
}

/**
 * "96% accuracy against 90%": the side the headline names first, as whole numbers that count up for
 * the eye only; a screen reader reads the final words at once (research design §33.16).
 */
function Accuracies({ totals }: Readonly<{ totals: EvaluationSet['totals'] }>) {
  const play = comparePlay(totals)
  const first: Side = play.kind === 'better' ? play.side : 'white'
  const second = otherSide(first)
  const firstAccuracy = wholeNumber(totals[first].accuracy)
  const secondAccuracy = wholeNumber(totals[second].accuracy)
  const percent = (value: number | null) => (value === null ? '–' : `${String(value)}%`)
  return (
    <p className="mt-0.5 text-sm tabular-nums">
      <span aria-hidden="true">
        <CountedPercent value={firstAccuracy} /> accuracy against{' '}
        <CountedPercent value={secondAccuracy} />
      </span>
      <span className="sr-only">
        {`${percent(firstAccuracy)} accuracy against ${percent(secondAccuracy)}`}
      </span>
    </p>
  )
}

/**
 * How long the Accuracies take to count up from 0: Final mix's 1000ms (Final mix comparison row
 * T11, #263).
 */
const ACCURACY_COUNT_MS = 1000

const wholeNumber = (accuracy: number | null): number | null =>
  accuracy === null ? null : Math.round(accuracy)

function CountedPercent({ value }: Readonly<{ value: number | null }>) {
  const shown = useCountedNumber(value ?? 0, 0, ACCURACY_COUNT_MS)
  return <b className="font-semibold">{value === null ? '–' : `${String(shown)}%`}</b>
}

function TurningPoint({
  move,
  words,
  onSelect,
}: Readonly<{ move: JudgedMove; words: string; onSelect: (ply: number) => void }>) {
  return (
    <button
      type="button"
      onClick={() => {
        onSelect(move.ply)
      }}
      className="mt-1 cursor-pointer rounded-sm text-left text-sm text-muted-foreground underline decoration-muted-foreground/60 underline-offset-4 outline-none hover:text-foreground hover:decoration-foreground focus-outline"
    >
      {words}
    </button>
  )
}

/** "Turning point: Llama plays b5 on move 9". */
function turningWords(game: Game, move: JudgedMove): string {
  const played = game.turns.find((turn) => turn.ply === move.ply)
  const san = played?.outcome === 'move' ? played.move_san : move.move_uci
  return `Turning point: ${sideShortName(game, move.color)} plays ${san} on move ${String(moveNumber(move.ply))}`
}

/** "GPT ahead": the words at the side's end of the story. */
function aheadName(game: Game, side: Side): string {
  return `${sideShortName(game, side)} ahead`
}

/** `GPT-4.1 mini`: the Model as the scoreboard names it, with the side when both play it. */
function player(game: Game, side: Side): string {
  const { agent, opponent } = agentsBy(game, side)
  const name = modelName(agent)
  if (agent.model !== opponent.model) return name
  return `${name} (${colourName(side)})`
}

const NO_JUDGED_MOVE = {
  white: 'White has no',
  black: 'Black has no',
  both: 'neither side has a',
} as const

/**
 * Who played better, and who won when that is someone else: an Agent can play more accurately and
 * still lose, by a Forfeit for example.
 */
function headline(game: FinishedGame, totals: EvaluationSet['totals']): string {
  const play = comparePlay(totals)
  switch (play.kind) {
    case 'even':
      return 'The two sides were evenly matched'
    case 'unjudged':
      return `Play cannot be compared: ${NO_JUDGED_MOVE[play.side]} judged move`
    case 'better': {
      const better = `${player(game, play.side)} played better`
      const winner = winningSide(game.result)
      if (winner === play.side) return better
      return winner === null
        ? `${better}, but the game was drawn`
        : `${better}, but ${player(game, winner)} won`
    }
    default:
      return unreachable(play)
  }
}
