import type { UseQueryResult } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { lazy, Suspense, useEffect, useEffectEvent, ViewTransition, type ReactElement } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { Experiment, ExperimentGame, ExperimentResults } from '../api.ts'
import { tileTitle } from '../findings.ts'
import { isFromOverview, OPEN_TILE_TITLE_ID, type Tile, type TileSlug } from '../tiles.ts'
import { CostDetails } from './CostDetails.tsx'
import { GamesDetails } from './GamesDetails.tsx'
import { NextStep } from './NextStep.tsx'
import { ToolUse } from './ToolUse.tsx'
import { ScreenErrorBoundary } from '@/shared/components/ScreenErrorBoundary.tsx'
import { unreachable } from '@/shared/lib/unreachable.ts'
import { cn } from '@/shared/lib/utils.ts'
import { buttonVariants } from '@/shared/ui/button.tsx'

// These bring Recharts: load them only when their tile is opened, so no other page downloads the
// chart library (#214).
const WhoIsAhead = lazy(() =>
  import('./WhoIsAhead.tsx').then((module) => ({ default: module.WhoIsAhead })),
)
const PlayQuality = lazy(() =>
  import('./PlayQuality.tsx').then((module) => ({ default: module.PlayQuality })),
)

interface TileContent {
  tile: Tile
  experiment: Experiment
  results: UseQueryResult<ExperimentResults>
  games: UseQueryResult<readonly ExperimentGame[]>
}

/** A tile at full size (#215). Escape and "Back to overview" close it, as the browser's Back does. */
export function OpenTile({
  tile,
  experiment,
  results,
  games,
}: Readonly<TileContent>): ReactElement {
  const title = tileTitle(tile.slug, experiment, results.data)
  const overview = `/experiments/${experiment.id}`
  const navigate = useNavigate()
  const location = useLocation()

  /** Goes back when the overview is the entry before, so opening and closing adds no history. */
  function close(): void {
    if (isFromOverview(location.state)) void navigate(-1)
    else void navigate(overview, { replace: true })
  }
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // A menu or drawer that closes on Escape has handled the key by now. A key held down repeats:
    // going back twice would leave the Experiment.
    if (event.key === 'Escape' && !event.defaultPrevented && !event.repeat) close()
  })
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <ViewTransition name={`experiment-${tile.slug}`} update="none">
      <section
        aria-labelledby={OPEN_TILE_TITLE_ID}
        className="glass-panel flex min-w-0 flex-col gap-5 p-5.5 lg:min-h-[calc(100svh-21rem)]"
      >
        {/* Final mix's pane (Final mix comparison E11): the finding says what the tile is about, so
            no topic label above it. */}
        <div className="flex items-start justify-between gap-3">
          <h2
            id={OPEN_TILE_TITLE_ID}
            tabIndex={-1}
            className="min-w-0 scroll-mt-24 text-2xl font-semibold wrap-anywhere outline-none"
          >
            {title}
          </h2>
          <Link
            to={overview}
            aria-label="Back to overview"
            onClick={(event) => {
              // A click with a modifier opens the overview in another tab, as any link does.
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              close()
            }}
            className={cn(
              buttonVariants({ variant: 'outline', size: 'icon' }),
              'size-10.5 shrink-0 rounded-full',
            )}
          >
            <X aria-hidden="true" />
          </Link>
        </div>
        <ScreenErrorBoundary what="this tile">
          <Suspense fallback={<Loading />}>
            <TileDetails tile={tile} experiment={experiment} results={results} games={games} />
          </Suspense>
        </ScreenErrorBoundary>
      </section>
    </ViewTransition>
  )
}

function TileDetails({ tile, experiment, results, games }: Readonly<TileContent>): ReactElement {
  const { slug } = tile
  switch (slug) {
    case 'games':
      return <GamesDetails experiment={experiment} games={games} />
    case 'cost':
      return <CostDetails experiment={experiment} />
    case 'ahead':
    case 'quality':
    case 'tools':
      return <ResultsDetails slug={slug} experiment={experiment} results={results} games={games} />
    default:
      return unreachable(slug)
  }
}

/** The opened tile that is about results, or why there is none to show. */
function ResultsDetails({
  slug,
  experiment,
  results,
  games,
}: Readonly<
  Omit<TileContent, 'tile'> & { slug: Exclude<TileSlug, 'games' | 'cost'> }
>): ReactElement | null {
  if (experiment.games.finished === 0) return <NextStep experiment={experiment} />
  // The page says why the results could not be loaded.
  if (!results.data) return results.isError ? null : <Loading />
  switch (slug) {
    case 'ahead':
      return <WhoIsAhead experiment={experiment} results={results.data} />
    case 'quality':
      return <PlayQuality experiment={experiment} results={results.data} games={games} />
    case 'tools':
      return <ToolUse experiment={experiment} results={results.data} />
    default:
      return unreachable(slug)
  }
}

function Loading(): ReactElement {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      Loading…
    </p>
  )
}
