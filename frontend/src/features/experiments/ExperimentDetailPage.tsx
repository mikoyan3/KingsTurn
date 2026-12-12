import { useDeferredValue, useLayoutEffect, useRef, useState, type ReactElement } from 'react'
import { Navigate, useParams } from 'react-router'
import {
  exportBundleUrl,
  useExperiment,
  useExperimentGames,
  useExperimentResults,
  type Experiment,
} from './api.ts'
import { AgentsDrawer } from './components/AgentsDrawer.tsx'
import { ExperimentScoreboard } from './components/ExperimentScoreboard.tsx'
import { OpenTile } from './components/OpenTile.tsx'
import { OpenTileLink } from './components/OpenTileLink.tsx'
import { OverviewTiles } from './components/OverviewTiles.tsx'
import { RankedScoreboard, type ChosenAgents } from './components/RankedScoreboard.tsx'
import { gameCount, statusLabel } from './status.ts'
import { OPEN_TILE_TITLE_ID, tileLinkId, TILES, type TileSlug } from './tiles.ts'
import { Page } from '@/shared/components/Page.tsx'
import { formatNumber, formatSpend, formatUsd } from '@/shared/lib/format.ts'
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
            {`The Experiment could not be loaded: ${experiment.error.message}`}
          </p>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Loading the Experiment…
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

  const [first, second, ...others] = experiment.agents
  return (
    <section className="flex flex-col gap-5">
      {first && second && others.length === 0 && (
        <ExperimentScoreboard
          first={first}
          second={second}
          played={experiment.games.finished > 0}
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
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight wrap-anywhere">{experiment.name}</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            {`${statusLabel(experiment.status)} · ${formatNumber(gameCount(experiment.games))} Games · ` +
              `Opening suite ${experiment.opening_suite} · Spend ` +
              `${formatSpend(Number(experiment.spend_usd))} of ${formatUsd(Number(experiment.spending_cap_usd))}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={exportBundleUrl(experiment.id)}
            download
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
          >
            Download Export bundle
          </a>
          <AgentsDrawer agents={experiment.agents} />
          {tile?.slug !== 'games' && second && (
            <OpenTileLink slug="games" className={buttonVariants({ size: 'sm' })}>
              Queue Game pairs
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
        <OverviewTiles experiment={experiment} results={results} games={games} />
      )}
    </section>
  )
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
