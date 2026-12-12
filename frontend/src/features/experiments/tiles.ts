/**
 * The tiles of an Experiment (#215), in display order. `slug` is the tile's part of its address
 * (`/experiments/:id/<slug>`), `topic` the question it answers.
 */
export const TILES = [
  { slug: 'ahead', topic: 'Who is ahead' },
  { slug: 'games', topic: 'Games' },
  { slug: 'quality', topic: 'Play quality' },
  { slug: 'tools', topic: 'Tool use' },
  { slug: 'cost', topic: 'Cost' },
] as const

export type Tile = (typeof TILES)[number]
export type TileSlug = Tile['slug']

/** The `state` of a history entry that a tile was opened with from the overview: closing it goes back. */
export const FROM_OVERVIEW = { fromOverview: true } as const

/** Whether the overview is the history entry before this one. */
export function isFromOverview(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'fromOverview' in state
}

/** The id of the link that opens a tile, which gets the focus back when the tile closes. */
export function tileLinkId(slug: TileSlug): string {
  return `open-tile-${slug}`
}

/** The id of an open tile's title, which gets the focus when the tile opens. */
export const OPEN_TILE_TITLE_ID = 'open-tile-title'
