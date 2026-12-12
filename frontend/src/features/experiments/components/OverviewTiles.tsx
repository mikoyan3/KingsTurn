import type { UseQueryResult } from '@tanstack/react-query'
import { Maximize2 } from 'lucide-react'
import { ViewTransition, type ReactElement, type ReactNode } from 'react'
import type { Experiment, ExperimentGame, ExperimentResults } from '../api.ts'
import { tileTitle } from '../findings.ts'
import { useOfferedTools } from '../offeredTools.ts'
import { TILES, tileLinkId, type TileSlug } from '../tiles.ts'
import { NextStep } from './NextStep.tsx'
import { OpenTileLink } from './OpenTileLink.tsx'
import { AheadBody, CostBody, GamesBody, QualityBody, ToolsBody } from './TileBodies.tsx'
import { cn } from '@/shared/lib/utils.ts'

interface TileContent {
  experiment: Experiment
  results: UseQueryResult<ExperimentResults>
  games: UseQueryResult<readonly ExperimentGame[]>
}

/**
 * The overview of an Experiment (#215, product design §11): one tile per question, titled with its
 * main finding. A whole tile is one link that opens it to full size.
 */
export function OverviewTiles(content: Readonly<TileContent>): ReactElement {
  const offered = useOfferedTools(content.experiment)
  const tiles = TILES.map((tile) => ({
    ...tile,
    title: tileTitle(tile.slug, content.experiment, content.results.data, offered),
  }))
  return (
    <ul
      aria-label="Overview"
      className="grid gap-4 md:grid-cols-2 lg:min-h-[calc(100svh-21rem)] lg:grid-cols-3 lg:grid-rows-2"
    >
      {tiles.map(({ slug, topic, title }) => (
        <li key={slug} className={cn('min-w-0', slug === 'ahead' && 'md:row-span-2')}>
          <ViewTransition name={`experiment-${slug}`} update="none">
            <div
              role="group"
              aria-label={topic}
              className="glass-panel relative flex h-full flex-col gap-4 p-5 transition-transform hover:-translate-y-0.5 has-[h2_a:focus-visible]:ring-3 has-[h2_a:focus-visible]:ring-ring/50 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  {title !== topic && <p className="text-sm text-muted-foreground">{topic}</p>}
                  <h2 className="text-xl font-semibold wrap-anywhere">
                    {/* Covers the whole tile, so it is one large link named by its finding. */}
                    <OpenTileLink
                      slug={slug}
                      id={tileLinkId(slug)}
                      className="outline-none after:absolute after:inset-0"
                    >
                      {title}
                    </OpenTileLink>
                  </h2>
                </div>
                <Maximize2 aria-hidden="true" className="mt-1 size-4 shrink-0 opacity-60" />
              </div>
              <TileBody slug={slug} {...content} />
            </div>
          </ViewTransition>
        </li>
      ))}
    </ul>
  )
}

function TileBody({
  slug,
  experiment,
  results,
  games,
}: Readonly<{ slug: TileSlug } & TileContent>): ReactNode {
  if (slug === 'games') return <GamesBody experiment={experiment} games={games} />
  if (slug === 'cost') return <CostBody experiment={experiment} />
  if (experiment.games.finished === 0) {
    return slug === 'ahead' ? (
      // Above the link that covers the tile, for the link inside it.
      <div className="relative z-10">
        <NextStep experiment={experiment} />
      </div>
    ) : (
      <p className="text-sm text-muted-foreground">Nothing to show before the first result.</p>
    )
  }
  if (!results.data) {
    return (
      <p className="text-sm text-muted-foreground">
        {results.isError ? 'Not available.' : 'Loading…'}
      </p>
    )
  }
  const Body = { ahead: AheadBody, quality: QualityBody, tools: ToolsBody }[slug]
  return <Body experiment={experiment} results={results.data} />
}
