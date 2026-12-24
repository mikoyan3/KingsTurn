import { describe, expect, it } from 'vitest'
import { gamesPage, type GamesPage } from './gamePages.ts'
import { matchGames, type MatchGame } from './miniMatches.ts'
import { baseline, experimentGame } from '@/test/fixtures/experiments.ts'

/** `count` queued Games in play order, each in the Game pair `pairOf` gives its number. */
function games(count: number, pairOf: (number: number) => number | null = () => null): MatchGame[] {
  const listed = Array.from({ length: count }, (_, index) =>
    experimentGame({
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      pair: pairOf(index + 1),
    }),
  )
  return matchGames(listed, baseline.agents)
}

/** Game 1 alone, then the 14 Game pairs of Games 2 to 29. */
const singleThenPairs = games(29, (number) => (number === 1 ? null : Math.floor(number / 2)))

/** The numbers of the first and the last Game a page shows, and how many it shows. */
function shown({ games: onPage }: GamesPage): (number | undefined)[] {
  return [onPage.at(0)?.number, onPage.at(-1)?.number, onPage.length]
}

describe('a page with one row per Game', () => {
  it('holds 50 Games in play order, and no mini match', () => {
    const page = gamesPage(games(120), 'rows', '2', 0)

    expect(page).toMatchObject({ page: 2, pages: 3, matches: [] })
    expect(shown(page)).toEqual([51, 100, 50])
  })

  it('holds the rest of the Games when it is the last one', () => {
    expect(shown(gamesPage(games(120), 'rows', '3', 0))).toEqual([101, 120, 20])
  })
})

describe('a page of mini matches', () => {
  it('holds 12 mini matches', () => {
    const page = gamesPage(singleThenPairs, 'matches', '1', 0)

    expect(page).toMatchObject({ page: 1, pages: 2 })
    expect(page.matches).toHaveLength(12)
    // Game 1 and 11 pairs.
    expect(shown(page)).toEqual([1, 23, 23])
  })

  it('takes up where the one before ended, without splitting a Game pair', () => {
    const page = gamesPage(singleThenPairs, 'matches', '2', 0)

    expect(page.matches.map((match) => match.pair)).toEqual([12, 13, 14])
    expect(shown(page)).toEqual([24, 29, 6])
  })
})

describe('which page is shown', () => {
  it.each([
    [1, 1],
    [50, 1],
    [51, 2],
    [120, 3],
  ])('is the one that holds Game %i, when none is asked for', (openAt, page) => {
    expect(gamesPage(games(120), 'rows', null, openAt).page).toBe(page)
  })

  it('is the one of mini matches that holds the Game to open at', () => {
    expect(gamesPage(singleThenPairs, 'matches', null, 24).page).toBe(2)
  })

  it('is the first when there is no Game to open at', () => {
    expect(gamesPage(games(120), 'rows', null, 0).page).toBe(1)
  })

  it('is the one asked for, not the one of the Game to open at', () => {
    expect(gamesPage(games(120), 'rows', '1', 101).page).toBe(1)
  })

  it.each([
    ['0', 1],
    ['-2', 1],
    ['99', 3],
    ['1.5', 1],
    ['two', 1],
  ])('is within the pages there are: asked "%s", shown %i', (asked, page) => {
    expect(gamesPage(games(120), 'rows', asked, 0).page).toBe(page)
  })
})
