/** The Games tile's list cut into pages, as mini matches or as one row per Game (#217). */
import { miniMatches, type MatchGame, type MiniMatch } from './miniMatches.ts'

export type GamesView = 'matches' | 'rows'

/** How many mini matches, or Games as rows, a page shows: up to 24 boards, or a table to scan. */
const PER_PAGE: Readonly<Record<GamesView, number>> = { matches: 12, rows: 50 }

export interface GamesPage {
  /** From 1. */
  readonly page: number
  readonly pages: number
  /** The page's Games, in play order. */
  readonly games: readonly MatchGame[]
  /** The page's mini matches; none in the view with one row per Game. */
  readonly matches: readonly MiniMatch[]
}

/**
 * The page `asked` for (the address's `page`), within the pages there are. Without one, the page
 * that holds Game number `openAt`, else the first.
 */
export function gamesPage(
  games: readonly MatchGame[],
  view: GamesView,
  asked: string | null,
  openAt: number,
): GamesPage {
  // Both views page over groups of Games: a pair is never split over two pages of mini matches.
  const matches = view === 'matches' ? miniMatches(games) : []
  const groups =
    view === 'matches' ? matches.map((match) => match.games) : games.map((game) => [game])
  const perPage = PER_PAGE[view]
  const pages = Math.ceil(groups.length / perPage)
  const opened = groups.findIndex((group) => group.some(({ number }) => number === openAt))
  const wanted = Number(asked ?? Math.floor(Math.max(opened, 0) / perPage) + 1)
  const page = Number.isInteger(wanted) ? Math.min(Math.max(wanted, 1), pages) : 1
  const from = (page - 1) * perPage
  return {
    page,
    pages,
    games: groups.slice(from, from + perPage).flat(),
    matches: matches.slice(from, from + perPage),
  }
}
