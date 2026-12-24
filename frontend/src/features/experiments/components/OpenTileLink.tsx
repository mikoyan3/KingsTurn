import type { ReactElement, ReactNode } from 'react'
import { Link, useLocation, useParams, type Location } from 'react-router'
import { FROM_OVERVIEW, type TileSlug } from '../tiles.ts'

/**
 * A link that opens a tile. From the overview it adds a history entry that says so, so closing the
 * tile can go back to it. From an open tile it replaces that tile's entry: closing still leads to
 * the overview.
 */
export function OpenTileLink({
  slug,
  id,
  className,
  children,
}: Readonly<{
  slug: TileSlug
  id?: string
  className?: string
  children: ReactNode
}>): ReactElement {
  const { experimentId = '', tile } = useParams()
  const location: Location<unknown> = useLocation()
  const isInTile = tile !== undefined
  return (
    <Link
      id={id}
      to={`/experiments/${experimentId}/${slug}`}
      replace={isInTile}
      state={isInTile ? location.state : FROM_OVERVIEW}
      className={className}
    >
      {children}
    </Link>
  )
}
