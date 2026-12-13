import { LoaderCircle } from 'lucide-react'
import { lazy, Suspense, type ReactElement } from 'react'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import { Button } from '@/shared/ui/button.tsx'
import type { EvaluationSet } from '../api/evaluations.ts'
import type { Game } from '../api/game.ts'
import { agentsBy, winningSide, type Side } from '../turnFacts.ts'
import { comparePlay, turningPoint, type JudgedMove } from '../verdict.ts'
import { ClassMark } from './ClassMark.tsx'
import { modelName } from '@/shared/lib/modelNames.ts'

// The chart library loads only once a verdict has a graph to draw: Home loads this feature for its
// board and must not download it (#225).
const WinningChancesGraph = lazy(() =>
  import('./WinningChancesGraph.tsx').then((module) => ({
    default: module.WinningChancesGraph,
  })),
)

type FinishedGame = Extract<Game, { status: 'finished' }>

/**
 * The place under the board once a Game has ended (product design §11, #213): the Referee is
 * reviewing it; then who played better, each side's Accuracy, the turning point, and the story of
 * the Game as a graph. A failed read is an error with a way to try again, never "reviewing".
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
  return (
    <section
      aria-label="Referee’s verdict"
      className="flex items-center gap-x-6 gap-y-3 max-sm:flex-col max-sm:items-stretch"
    >
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        {/* Always on screen, so that a screen reader announces the verdict when it arrives. */}
        <div role="status">
          {evaluationSet ? (
            <>
              <h2 className="text-lg leading-tight font-semibold">
                {headline(game, evaluationSet.totals)}
              </h2>
              <p className="text-sm tabular-nums">{accuracies(evaluationSet.totals)}</p>
            </>
          ) : (
            !failed && (
              <p className="flex items-center gap-3 text-lg font-medium">
                <LoaderCircle
                  aria-hidden="true"
                  className="size-5 animate-spin motion-reduce:animate-none"
                />
                {loading ? 'Loading the verdict…' : 'The referee is reviewing the game'}
              </p>
            )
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
          <TurningPoint
            move={turning}
            label={labels.get(turning.ply) ?? `Ply ${turning.ply}`}
            onSelect={onSelect}
          />
        ) : (
          evaluationSet &&
          evaluationSet.moves.length > 0 && (
            <p className="text-sm text-muted-foreground">This Game had no single turning point.</p>
          )
        )}
      </div>
      {evaluationSet && evaluationSet.moves.length > 0 && (
        <div className="min-w-0 flex-[1.3]">
          {/* The graph's height while its code loads, so the verdict does not jump. */}
          <Suspense fallback={<div className="h-24" />}>
            <WinningChancesGraph
              evaluationSet={evaluationSet}
              labels={labels}
              turningPly={turning?.ply}
              selectedPly={selectedPly}
              onSelect={onSelect}
            />
          </Suspense>
        </div>
      )}
    </section>
  )
}

function TurningPoint({
  move,
  label,
  onSelect,
}: Readonly<{ move: JudgedMove; label: string; onSelect: (ply: number) => void }>) {
  return (
    <button
      type="button"
      title={`${MOVE_CLASSES[move.move_class].name}: the Move that lost its own side the most Winning chances`}
      onClick={() => {
        onSelect(move.ply)
      }}
      className="cursor-pointer rounded-sm text-left text-sm underline decoration-muted-foreground underline-offset-4 outline-none hover:decoration-foreground focus-outline"
    >
      Turning point: <span className="font-semibold">{label}</span>
      <ClassMark moveClass={move.move_class} />
    </button>
  )
}

/** `GPT-4.1 mini (White)`: the Model as the scoreboard names it, with the side for self-play. */
function player(game: Game, side: Side): string {
  return `${modelName(agentsBy(game, side).agent)} (${side === 'white' ? 'White' : 'Black'})`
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
      return `Play cannot be compared: ${NO_JUDGED_MOVE[play.side]} judged Move`
    case 'better': {
      const better = `${player(game, play.side)} played better`
      const winner = winningSide(game.result)
      if (winner === play.side) return better
      return winner === null
        ? `${better}, but the Game was drawn`
        : `${better}, but ${player(game, winner)} won`
    }
    default:
      return unreachable(play)
  }
}

function accuracies({ white, black }: EvaluationSet['totals']): string {
  const shown = (accuracy: number | null) => accuracy?.toFixed(1) ?? '–'
  return `Accuracy: White ${shown(white.accuracy)}, Black ${shown(black.accuracy)}`
}
