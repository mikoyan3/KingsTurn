import type { EvaluationSet, MoveClass, MoveQualityTotals } from '../api/evaluations.ts'
import type { ReactElement } from 'react'
import type { Game } from '../api/game.ts'
import { formatNumber, formatWords } from '@/shared/lib/format.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'

/** The classes counted in the table, best first; Good is the unmarked rest. */
const COUNTED: readonly MoveClass[] = ['great', 'best', 'inaccuracy', 'mistake', 'blunder']

/**
 * The Game in one glance (product design §4): its result, how it ended (with the Forfeit reason),
 * and, once the Referee has judged it, each Agent's Accuracy, average centipawn loss and move
 * classes, next to the Illegal move attempts from the trace. When the Evaluation sets could not be
 * loaded (`evaluationSetsError`) and none is shown, it says so instead of calling the Game unjudged.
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
    <section aria-labelledby="game-summary-title" className="flex flex-col gap-3">
      <h2 id="game-summary-title" className="text-sm font-medium">
        Game summary
      </h2>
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
          {`The Referee's Evaluation sets could not be loaded: ${evaluationSetsError.message}`}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Not evaluated by the Referee yet.</p>
      )}
    </section>
  )
}

function MoveQualityTable({
  game,
  evaluationSet,
}: Readonly<{ game: Game; evaluationSet: EvaluationSet }>) {
  const rows = [
    {
      name: `${game.white_agent.name} (White)`,
      color: 'white',
      totals: evaluationSet.totals.white,
    },
    {
      name: `${game.black_agent.name} (Black)`,
      color: 'black',
      totals: evaluationSet.totals.black,
    },
  ] as const
  return (
    <div className="max-w-3xl overflow-x-auto">
      <table className="w-full border-collapse text-sm [&_td]:px-2 [&_td]:py-1 [&_th]:px-2 [&_th]:py-1 [&_td:first-child]:pl-0 [&_th:first-child]:pl-0">
        <caption className="sr-only">Move quality by Agent</caption>
        <thead>
          <tr className="border-b text-right align-bottom text-muted-foreground [&>th:first-child]:text-left">
            <th scope="col" className="font-normal">
              Agent
            </th>
            <th scope="col" className="font-normal">
              Accuracy
            </th>
            <th scope="col" className="font-normal">
              Avg centipawn loss
            </th>
            {COUNTED.map((moveClass) => (
              <th
                key={moveClass}
                scope="col"
                className="font-normal"
                title={MOVE_CLASSES[moveClass].name}
              >
                <span aria-hidden="true">{MOVE_CLASSES[moveClass].symbol}</span>
                <span className="sr-only">{MOVE_CLASSES[moveClass].name}</span>
              </th>
            ))}
            <th scope="col" className="font-normal">
              Illegal move attempts
            </th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map(({ name, color, totals }) => (
            <tr key={color} className="text-right align-top [&>td:first-child]:text-left">
              <td>{name}</td>
              <td>{decimal(totals.accuracy, 1)}</td>
              <td>{decimal(totals.average_centipawn_loss, 0)}</td>
              {COUNTED.map((moveClass) => (
                <td key={moveClass}>{totals.class_counts[moveClass]}</td>
              ))}
              <td>
                {formatNumber(
                  game.turns
                    .filter((turn) => turn.color === color)
                    .reduce((sum, turn) => sum + turn.illegal_move_attempts, 0),
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** How the Game ended: `Checkmate`, `Forfeit: illegal move limit`, or its status while unended. */
function ending(game: Game): string {
  switch (game.status) {
    case 'queued':
    case 'running':
      return 'Still being played'
    case 'aborted':
      return 'Aborted (no result)'
    case 'finished':
      return game.termination === 'forfeit'
        ? `Forfeit: ${formatWords(game.forfeit_reason ?? 'unknown')}`
        : capitalised(formatWords(game.termination))
    default:
      return unreachable(game)
  }
}

const capitalised = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1)

function decimal(value: MoveQualityTotals['accuracy'], digits: number): string {
  return value === null ? '–' : value.toFixed(digits)
}
