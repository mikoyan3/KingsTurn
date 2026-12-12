import type { ReactElement } from 'react'
import { Link } from 'react-router'
import { judgedGames, type AgentAccuracies } from '../accuracies.ts'
import { FEW_GAMES } from '../findings.ts'
import { formatDecimal } from '../resultsFormat.ts'

const TITLE_ID = 'accuracy-numbers-title'

/** The Accuracy of every Game in plain numbers, while there are too few for a graph (#218). */
export function AccuracyNumbers({
  accuracies,
  className,
}: Readonly<{ accuracies: readonly AgentAccuracies[]; className: string }>): ReactElement {
  return (
    <section aria-labelledby={TITLE_ID} className={className}>
      <h3 id={TITLE_ID} className="font-sans text-base font-medium">
        Accuracy of every Game so far
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {judgedGames(accuracies) === 0
          ? 'The Referee has not judged a Game yet.'
          : `From 0 to 100. With ${String(FEW_GAMES)} judged Games this becomes a graph.`}
      </p>
      {judgedGames(accuracies) > 0 && (
        <ul className="mt-4 flex flex-col gap-5">
          {accuracies.map(({ row, name, colour, games }) => (
            <li key={row.agent.id} aria-label={name} className="flex flex-col gap-1.5">
              <div className="flex items-baseline gap-2">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: colour }}
                />
                <span className="min-w-0 flex-1 text-sm wrap-anywhere">{name}</span>
                <span className="shrink-0 text-sm text-muted-foreground">
                  {'Accuracy '}
                  <span className="text-lg font-semibold text-foreground tabular-nums">
                    {formatDecimal(row.accuracy, 1)}
                  </span>
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums">
                {games.map(({ gameId, number, accuracy }, index) => (
                  <Link
                    // An Agent that plays itself has the same Game twice.
                    key={`${gameId}-${String(index)}`}
                    to={`/games/${gameId}`}
                    className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {`Game ${String(number)}: ${formatDecimal(accuracy, 1)}`}
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
