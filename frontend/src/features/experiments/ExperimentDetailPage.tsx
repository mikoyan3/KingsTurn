import { useDeferredValue, useLayoutEffect, useRef, useState, type ReactElement } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useExperiment, useExperimentGames, useExperimentResults, type Experiment } from './api.ts'
import { AgentsDrawer } from './components/AgentsDrawer.tsx'
import { ExperimentScoreboard } from './components/ExperimentScoreboard.tsx'
import { OpenTile } from './components/OpenTile.tsx'
import { OpenTileLink } from './components/OpenTileLink.tsx'
import { OverviewTiles } from './components/OverviewTiles.tsx'
import { RankedScoreboard, type ChosenAgents } from './components/RankedScoreboard.tsx'
import { matchGames } from './miniMatches.ts'
import { OPEN_TILE_TITLE_ID, tileLinkId, TILES, type TileSlug } from './tiles.ts'
import { Page } from '@/shared/components/Page.tsx'
import { useMotionClass } from '@/shared/lib/useMotionClass.ts'
import { cn } from '@/shared/lib/utils.ts'
import { buttonVariants } from '@/shared/ui/button.tsx'

/**
 * The main working screen (product design §11, #215): one Experiment as an overview of tiles, each
 * answering one question, or one of those tiles at full size (`/experiments/:id/<tile>`).
 */
export function ExperimentDetailPage(): ReactElement {
  const { experimentId = '', tile } = useParams()
  const experiment = useExperiment(experimentId)

  if (tile !== undefined && !TILES.some(({ slug }) => slug === tile)) {
    return <Navigate to={`/experiments/${experimentId}`} replace />
  }
  if (!experiment.data) {
    return (
      <Page title="Experiment">
        {experiment.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {`The experiment could not be loaded: ${experiment.error.message}`}
          </p>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Loading the experiment…
          </p>
        )}
      </Page>
    )
  }
  return <ExperimentScreen key={experimentId} experiment={experiment.data} />
}

function ExperimentScreen({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  // Deferred so that closing animates: React renders the browser's Back (`popstate`) at once, without
  // a view transition, but renders a deferred value with one.
  const slug = useDeferredValue(useParams().tile)
  const tile = TILES.find((candidate) => candidate.slug === slug)
  const results = useExperimentResults(experiment)
  const games = useExperimentGames(experiment.id, experiment.status === 'active')
  // Kept here, so that the choice is still there after a tile was open.
  const [chosen, setChosen] = useState<ChosenAgents>([])
  useFocusOnOpenAndClose(tile?.slug)
  const riseIn = useRiseInUntilTileToggled(slug)

  const [first, second, ...others] = experiment.agents
  // The Game being played now, which "Watch game N" opens (research design §33.9).
  const live = matchGames(games.data ?? [], experiment.agents).find(
    ({ game }) => game.status === 'running',
  )
  return (
    <section className={cn('flex flex-col gap-5', riseIn)}>
      {first && second && others.length === 0 && (
        <ExperimentScoreboard
          first={first}
          second={second}
          hasPlayed={experiment.games.finished > 0}
          results={results}
        />
      )}
      {!tile && others.length > 0 && experiment.games.finished > 0 && results.data && (
        <RankedScoreboard
          experiment={experiment}
          results={results.data}
          chosen={chosen}
          onChoose={setChosen}
        />
      )}
      {/* Final mix's title row (#257, research design §33.9): the name, then what to do next. */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight wrap-anywhere">{experiment.name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {live && (
            <Link
              to={`/games/${live.game.id}`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {`Watch game ${String(live.number)}`}
            </Link>
          )}
          <AgentsDrawer experiment={experiment} />
          {tile?.slug !== 'games' && second && (
            <OpenTileLink slug="games" className={buttonVariants({ size: 'sm' })}>
              Play more games
            </OpenTileLink>
          )}
        </div>
      </div>
      {results.isError && !results.data && (
        <p role="alert" className="text-sm text-destructive">
          {`The results could not be loaded: ${results.error.message}`}
        </p>
      )}
      {tile ? (
        <OpenTile
          // A tile that failed to load must not keep the next one from showing.
          key={tile.slug}
          tile={tile}
          experiment={experiment}
          results={results}
          games={games}
        />
      ) : (
        <OverviewTiles
          experiment={experiment}
          results={results}
          games={games}
          shouldRiseIn={riseIn !== undefined}
        />
      )}
    </section>
  )
}

/**
 * The class that makes the screen's blocks and tiles rise in when it opens (#263); none once a tile
 * was opened or closed, which the tile's own transition shows.
 */
function useRiseInUntilTileToggled(slug: string | undefined): string | undefined {
  const [firstSlug] = useState(slug)
  const [hasToggledTile, setHasToggledTile] = useState(false)
  if (!hasToggledTile && slug !== firstSlug) setHasToggledTile(true)
  const motion = useMotionClass('rise-in-children')
  return hasToggledTile ? undefined : motion
}

/**
 * Puts the focus on a tile's title when it opens and back on its link when it closes, however that
 * happened. The first render moves nothing: the page was opened at that address.
 */
function useFocusOnOpenAndClose(open: TileSlug | undefined): void {
  const before = useRef(open)
  useLayoutEffect(() => {
    const closed = before.current
    before.current = open
    if (closed === open) return
    const target = open ? OPEN_TILE_TITLE_ID : closed && tileLinkId(closed)
    if (target) document.getElementById(target)?.focus()
  }, [open])
}
