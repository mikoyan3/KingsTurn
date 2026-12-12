import type { UseQueryResult } from '@tanstack/react-query'
import { Minimize2 } from 'lucide-react'
import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  ViewTransition,
  type ReactElement,
  type ReactNode,
} from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { Experiment, ExperimentGame, ExperimentResults } from '../api.ts'
import { tileTitle } from '../findings.ts'
import { useOfferedTools, type OfferedTools } from '../offeredTools.ts'
import { isFromOverview, OPEN_TILE_TITLE_ID, type Tile } from '../tiles.ts'
import { CostDetails } from './CostDetails.tsx'
import { GamesDetails } from './GamesDetails.tsx'
import { NextStep } from './NextStep.tsx'
import { ToolUse } from './ToolUse.tsx'
import { ScreenErrorBoundary } from '@/shared/components/ScreenErrorBoundary.tsx'
import { unreachable } from '@/shared/lib/unreachable.ts'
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
  const offered = useOfferedTools(experiment)
  const title = tileTitle(tile.slug, experiment, results.data, offered)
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
        className="glass-panel flex min-w-0 flex-col gap-6 p-6 lg:min-h-[calc(100svh-21rem)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title !== tile.topic && <p className="text-sm text-muted-foreground">{tile.topic}</p>}
            <h2
              id={OPEN_TILE_TITLE_ID}
              tabIndex={-1}
              className="scroll-mt-24 text-2xl font-semibold wrap-anywhere outline-none"
            >
              {title}
            </h2>
          </div>
          <Link
            to={overview}
            onClick={(event) => {
              // A click with a modifier opens the overview in another tab, as any link does.
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              close()
            }}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <Minimize2 aria-hidden="true" />
            Back to overview
          </Link>
        </div>
        <ScreenErrorBoundary what="this tile">
          <Suspense fallback={<Loading />}>
            <TileDetails
              tile={tile}
              experiment={experiment}
              results={results}
              games={games}
              offered={offered}
            />
          </Suspense>
        </ScreenErrorBoundary>
      </section>
    </ViewTransition>
  )
}

function TileDetails({
  tile,
  experiment,
  results,
  games,
  offered,
}: Readonly<TileContent & { offered: OfferedTools | undefined }>): ReactNode {
  const { slug } = tile
  if (slug === 'games') return <GamesDetails experiment={experiment} games={games} />
  if (slug === 'cost') return <CostDetails experiment={experiment} />
  if (experiment.games.finished === 0) return <NextStep experiment={experiment} />
  // The page says why the results could not be loaded.
  if (!results.data) return results.isError ? null : <Loading />
  switch (slug) {
    case 'ahead':
      return <WhoIsAhead experiment={experiment} results={results.data} />
    case 'quality':
      return <PlayQuality experiment={experiment} results={results.data} games={games} />
    case 'tools':
      return offered ? (
        <ToolUse experiment={experiment} results={results.data} offered={offered} />
      ) : (
        <Loading />
      )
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
