import type { UseQueryResult } from '@tanstack/react-query'
import { Maximize2 } from 'lucide-react'
import { ViewTransition, type ReactElement } from 'react'
import type { Experiment, ExperimentGame, ExperimentResults } from '../api.ts'
import { tileTitle } from '../findings.ts'
import { TILES, tileLinkId, type TileSlug } from '../tiles.ts'
import { NextStep } from './NextStep.tsx'
import { OpenTileLink } from './OpenTileLink.tsx'
import { AheadBody, CostBody, GamesBody, QualityBody, ToolsBody } from './TileBodies.tsx'
import { unreachable } from '@/shared/lib/unreachable.ts'
import { cn } from '@/shared/lib/utils.ts'

interface TileContent {
  experiment: Experiment
  results: UseQueryResult<ExperimentResults>
  games: UseQueryResult<readonly ExperimentGame[]>
}

/**
 * The overview of an Experiment (#215, product design §11): one tile per question, titled with its
 * main finding. A whole tile is one link that opens it to full size. With `shouldRiseIn` the tiles
 * rise in one after another (#263).
 */
export function OverviewTiles({
  shouldRiseIn,
  ...content
}: Readonly<TileContent & { shouldRiseIn: boolean }>): ReactElement {
  const tiles = TILES.map((tile) => ({
    ...tile,
    title: tileTitle(tile.slug, content.experiment, content.results.data),
  }))
  return (
    <ul
      aria-label="Overview"
      // Final mix's grid (Final mix comparison E3): twelve columns, who is ahead down both rows at
      // the left.
      className={cn(
        'grid gap-5 md:grid-cols-2 lg:grid-cols-12 lg:grid-rows-[minmax(280px,calc(52svh-187px))_minmax(245px,calc(48svh-187px))] lg:[@media(max-height:800px)]:grid-rows-[290px_280px]',
        shouldRiseIn && 'rise-in-children',
      )}
    >
      {tiles.map(({ slug, topic, title }) => (
        <li key={slug} className={cn('min-w-0', AREAS[slug])}>
          <ViewTransition name={`experiment-${slug}`} update="none">
            <div
              role="group"
              aria-label={topic}
              className="glass-panel panel-hover relative flex h-full flex-col gap-3 overflow-hidden p-5.5 has-[h2_a:focus-visible]:outline-3 has-[h2_a:focus-visible]:outline-offset-2 has-[h2_a:focus-visible]:outline-focus"
            >
              <div className="flex items-start gap-2.5">
                {/* The finding alone (Final mix comparison E4); the topic names the tile for
                    assistive technology. */}
                <h2 className="min-w-0 flex-1 text-xl font-semibold wrap-anywhere">
                  {/* Covers the whole tile, so it is one large link named by its finding. */}
                  <OpenTileLink
                    slug={slug}
                    id={tileLinkId(slug)}
                    className="outline-none after:absolute after:inset-0"
                  >
                    {title}
                  </OpenTileLink>
                </h2>
                <Maximize2
                  aria-hidden="true"
                  strokeWidth={1.8}
                  className="mt-0.5 size-[19px] shrink-0 opacity-60"
                />
              </div>
              {/* Final mix's `.fill`: the body centred in the space the heading leaves (Final mix
                  comparison E5). */}
              <div
                className={cn(
                  'flex min-h-0 flex-1 flex-col',
                  slug === 'games' ? 'justify-evenly' : 'justify-center-safe',
                )}
              >
                <TileBody slug={slug} {...content} />
              </div>
            </div>
          </ViewTransition>
        </li>
      ))}
    </ul>
  )
}

/**
 * Where each tile sits in Final mix's twelve columns (Final mix comparison E3); two columns on a
 * tablet.
 */
const AREAS: Readonly<Record<TileSlug, string>> = {
  ahead: 'md:row-span-2 lg:col-span-4 lg:row-span-2',
  games: 'lg:col-span-4',
  quality: 'lg:col-span-4',
  tools: 'lg:col-span-6',
  cost: 'lg:col-span-2',
}

function TileBody({
  slug,
  experiment,
  results,
  games,
}: Readonly<{ slug: TileSlug } & TileContent>): ReactElement {
  switch (slug) {
    case 'games':
      return <GamesBody experiment={experiment} games={games} />
    case 'cost':
      return <CostBody experiment={experiment} />
    case 'ahead':
    case 'quality':
    case 'tools':
      return <ResultsBody slug={slug} experiment={experiment} results={results} />
    default:
      return unreachable(slug)
  }
}

/** The body of a tile that is about results, or why it has none yet. */
function ResultsBody({
  slug,
  experiment,
  results,
}: Readonly<{
  slug: Exclude<TileSlug, 'games' | 'cost'>
  experiment: Experiment
  results: UseQueryResult<ExperimentResults>
}>): ReactElement {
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
