import type { EvaluationSet, MoveClass, MoveQualityTotals } from '../api/evaluations.ts'
import { Fragment, type ReactElement, type ReactNode } from 'react'
import type { Game } from '../api/game.ts'
import { formatNumber } from '@/shared/lib/format.ts'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'
import { ending, sideLabel, type Side } from '../turnFacts.ts'
import { Term } from '@/shared/components/Term.tsx'

/** The classes counted in the table, best first; Good is the unmarked rest. */
const COUNTED: readonly MoveClass[] = ['great', 'best', 'inaccuracy', 'mistake', 'blunder']

/**
 * The Game in one glance (product design §4), inside the closed "Game summary" at the drawer's foot
 * (research design §33.8): its result, how it ended (with the Forfeit reason), and, once the Referee has
 * judged it, each Agent's Accuracy, average centipawn loss and move classes, next to the Illegal
 * move attempts from the trace. When the Evaluation sets could not be loaded (`evaluationSetsError`)
 * and none is shown, it says so instead of calling the Game unjudged.
 */
export function GameSummary({
  game,
  evaluationSet,
  evaluationSetsError,
}: Readonly<{
  game: Game
  evaluationSet: EvaluationSet | undefined
  evaluationSetsError: Error | null
}>): ReactElement {
  return (
    <section aria-label="Game summary" className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Result</dt>
        <dd className="tabular-nums">{game.status === 'finished' ? game.result : 'Not decided'}</dd>
        <dt className="text-muted-foreground">Ended by</dt>
        <dd>{ending(game)}</dd>
      </dl>
      {evaluationSet ? (
        <MoveQualityTable game={game} evaluationSet={evaluationSet} />
      ) : evaluationSetsError ? (
        <p role="alert" className="text-sm text-destructive">
          {`The referee's evaluation sets could not be loaded: ${evaluationSetsError.message}`}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">The referee has not reviewed this game yet.</p>
      )}
    </section>
  )
}

/** One row per measure and one column per Agent, so that it fits the drawer. */
function MoveQualityTable({
  game,
  evaluationSet,
}: Readonly<{ game: Game; evaluationSet: EvaluationSet }>) {
  const { white, black } = evaluationSet.totals
  const illegalMoveAttempts = (color: Side) =>
    formatNumber(
      game.turns
        .filter((turn) => turn.color === color)
        .reduce((sum, turn) => sum + turn.illegal_move_attempts, 0),
    )
  const row = (label: ReactNode, whiteValue: ReactNode, blackValue: ReactNode) => (
    <tr className="text-right align-top">
      <th scope="row" className="text-left font-normal text-muted-foreground">
        {label}
      </th>
      <td>{whiteValue}</td>
      <td>{blackValue}</td>
    </tr>
  )
  return (
    <table className="w-full border-collapse text-sm [&_td]:py-1 [&_td]:pl-3 [&_th]:py-1">
      <caption className="sr-only">Move quality by agent</caption>
      <thead>
        <tr className="border-b text-right align-bottom [&>th]:pl-3 [&>th]:font-medium">
          <td />
          <th scope="col">{sideLabel(game, 'white')}</th>
          <th scope="col">{sideLabel(game, 'black')}</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {row('Accuracy', decimal(white.accuracy, 1), decimal(black.accuracy, 1))}
        {row(
          'Avg centipawn loss',
          decimal(white.average_centipawn_loss, 0),
          decimal(black.average_centipawn_loss, 0),
        )}
        {COUNTED.map((moveClass) => (
          <Fragment key={moveClass}>
            {row(
              <>
                <span aria-hidden="true">{MOVE_CLASSES[moveClass].symbol}</span>{' '}
                {MOVE_CLASSES[moveClass].name}
              </>,
              white.class_counts[moveClass],
              black.class_counts[moveClass],
            )}
          </Fragment>
        ))}
        {row(
          <Term exact="Illegal move attempt">Illegal tries</Term>,
          illegalMoveAttempts('white'),
          illegalMoveAttempts('black'),
        )}
      </tbody>
    </table>
  )
}

function decimal(value: MoveQualityTotals['accuracy'], digits: number): string {
  return value === null ? '–' : value.toFixed(digits)
}
