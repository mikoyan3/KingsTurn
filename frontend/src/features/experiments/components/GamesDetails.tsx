import type { UseQueryResult } from '@tanstack/react-query'
import { lazy, Suspense, useState, type ReactElement } from 'react'
import { useLocation, useSearchParams, type Location } from 'react-router'
import type { Experiment, ExperimentGame } from '../api.ts'
import { matchGames, miniMatches } from '../miniMatches.ts'
import { gameColumns } from './gameColumns.tsx'
import { QueuePairsForm } from './QueuePairsForm.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'
import { ScreenErrorBoundary } from '@/shared/components/ScreenErrorBoundary.tsx'
import { formatNumber } from '@/shared/lib/format.ts'
import { Button } from '@/shared/ui/button.tsx'

// Brings the board library: loaded only when mini matches are shown, so no other page grows (#214).
const MiniMatches = lazy(() =>
  import('./MiniMatches.tsx').then((module) => ({ default: module.MiniMatches })),
)

type Games = UseQueryResult<readonly ExperimentGame[]>

const VIEWS = [
  { view: 'matches', label: 'Mini matches' },
  { view: 'rows', label: 'One row per Game' },
] as const
type View = (typeof VIEWS)[number]['view']

/** How many mini matches, or Games as rows, a page shows: up to 24 boards, or a table to scan. */
const PER_PAGE = { matches: 12, rows: 50 } as const

/** The opened "Games" tile: queueing Game pairs, and every Game with a link to the Game viewer. */
export function GamesDetails({
  experiment,
  games,
}: Readonly<{ experiment: Experiment; games: Games }>): ReactElement {
  return (
    <div className="flex flex-col gap-4">
      <QueuePairsForm experiment={experiment} />
      <GamesList experiment={experiment} games={games} />
    </div>
  )
}

function GamesList({
  experiment,
  games,
}: Readonly<{ experiment: Experiment; games: Games }>): ReactElement {
  if (!games.data) {
    return games.isError ? (
      <p role="alert" className="text-sm text-destructive">
        {`The Games could not be loaded: ${games.error.message}`}
      </p>
    ) : (
      <Loading />
    )
  }
  if (games.data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No Games yet. Queue Game pairs above to start.
      </p>
    )
  }
  return <PagedGames agents={experiment.agents} games={games.data} />
}

/**
 * The Games as mini matches or as one row per Game, a page at a time. The view and the page are in the
 * address, so that they are still there after a Game was opened. Without a page in it, the list opens
 * at the Game being played, else at the first.
 */
function PagedGames({
  agents,
  games,
}: Readonly<{
  agents: Experiment['agents']
  games: readonly ExperimentGame[]
}>): ReactElement {
  const [params, setParams] = useSearchParams()
  const location: Location<unknown> = useLocation()
  const view: View = params.get('view') === 'rows' ? 'rows' : 'matches'

  // Settled once: the page must not turn by itself when the next Game starts.
  const [firstShown] = useState(() => games.findIndex(({ status }) => status === 'running') + 1)
  const all = matchGames(games, agents)
  // Both views page over groups of Games: a pair is never split over two pages of mini matches.
  const matches = view === 'matches' ? miniMatches(all) : []
  const groups =
    view === 'matches' ? matches.map((match) => match.games) : all.map((game) => [game])
  const perPage = PER_PAGE[view]
  const pages = Math.ceil(groups.length / perPage)
  const first = groups.findIndex((group) => group.some(({ number }) => number === firstShown))
  const asked = Number(params.get('page') ?? Math.floor(Math.max(first, 0) / perPage) + 1)
  const page = Number.isInteger(asked) ? Math.min(Math.max(asked, 1), pages) : 1
  const from = (page - 1) * perPage
  const shown = groups.slice(from, from + perPage).flat()

  function show(next: Readonly<{ view: View; page?: number }>): void {
    setParams(
      {
        ...(next.view === 'rows' && { view: next.view }),
        ...(next.page !== undefined && { page: String(next.page) }),
      },
      // Keeps how the tile was opened, so that closing it still goes back to the overview.
      { replace: true, state: location.state },
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">
          A mini match is two Games from the same position with the colours swapped. Choose a Game
          to replay it.
        </p>
        <div role="group" aria-label="Show the Games as" className="flex gap-2">
          {VIEWS.map((option) => (
            <Button
              key={option.view}
              size="sm"
              variant={view === option.view ? 'default' : 'ghost'}
              aria-pressed={view === option.view}
              onClick={() => {
                show({ view: option.view })
              }}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>
      {pages > 1 && (
        <nav aria-label="Pages of Games" className="flex flex-wrap items-center gap-3">
          <PageButton
            label="Previous"
            disabled={page === 1}
            onClick={() => {
              show({ view, page: page - 1 })
            }}
          />
          <p role="status" aria-label="Page" className="text-sm tabular-nums">
            {`Games ${formatNumber(shown.at(0)?.number ?? 0)}–${formatNumber(shown.at(-1)?.number ?? 0)} of ${formatNumber(games.length)}`}
          </p>
          <PageButton
            label="Next"
            disabled={page === pages}
            onClick={() => {
              show({ view, page: page + 1 })
            }}
          />
        </nav>
      )}
      {view === 'rows' ? (
        <DataTable label="Games" columns={gameColumns} data={shown} />
      ) : (
        <ScreenErrorBoundary what="the mini matches">
          <Suspense fallback={<Loading />}>
            <MiniMatches matches={matches.slice(from, from + perPage)} agents={agents} />
          </Suspense>
        </ScreenErrorBoundary>
      )}
    </div>
  )
}

/** Stays focusable when disabled, so that reaching the last page does not lose the focus. */
function PageButton({
  label,
  disabled,
  onClick,
}: Readonly<{ label: string; disabled: boolean; onClick: () => void }>): ReactElement {
  return (
    <Button
      size="sm"
      variant="outline"
      aria-disabled={disabled}
      className="aria-disabled:opacity-50"
      onClick={disabled ? undefined : onClick}
    >
      {label}
    </Button>
  )
}

function Loading(): ReactElement {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      Loading the Games…
    </p>
  )
}
