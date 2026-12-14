import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { baseline, experimentGame } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'
import type { ExperimentGame } from './api.ts'

// Each opened tile in Final mix's look and order, with every built ability after it (#258, research
// design §33.11, §33.15, review row E11).

// Loaded on demand by the tiles; loading them here keeps the first test within its time (#270).
beforeAll(() =>
  Promise.all([
    import('./components/WhoIsAhead.tsx'),
    import('./components/PlayQuality.tsx'),
    import('./components/MiniMatches.tsx'),
  ]),
)

function open(slug: string): void {
  window.history.pushState({}, '', `/experiments/${baseline.id}/${slug}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
}

/** The opened tile, once its title is there. */
async function openedTile(slug: string, title: string | RegExp): Promise<HTMLElement> {
  open(slug)
  const heading = await screen.findByRole('heading', { level: 2, name: title })
  const tile = heading.closest('section')
  if (!tile) throw new Error('The title is not inside the tile')
  return tile
}

/** Whether `first` comes before `second` in the page. */
function before(first: Element, second: Element): boolean {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)
}

describe('the opened tile', () => {
  it('has its finding as the title alone', async () => {
    const tile = await openedTile('ahead', 'claude-test is ahead so far')

    expect(within(tile).queryByText('Who is ahead')).not.toBeInTheDocument()
  })

  it('closes with an icon that is named for what it does', async () => {
    const tile = await openedTile('ahead', 'claude-test is ahead so far')

    const close = within(tile).getByRole('link', { name: 'Back to overview' })
    expect(close).toHaveTextContent('')
    expect(close).toHaveAttribute('href', `/experiments/${baseline.id}`)
  })
})

describe('who is ahead, opened, between two Agents', () => {
  it('says why in a sentence, with care while the Games are few', async () => {
    const tile = await openedTile('ahead', 'claude-test is ahead so far')

    expect(
      await within(tile).findByText(
        'claude-test tries fewer illegal moves. 3 games is a small sample, so this could still change.',
      ),
    ).toBeInTheDocument()
  })

  it('shows the score, the measures, the win bar and the leaderboard, in that order', async () => {
    const tile = await openedTile('ahead', 'claude-test is ahead so far')

    const score = await within(tile).findByText('1 : 2')
    const measures = within(tile).getByRole('list', { name: 'Measures' })
    const bar = await within(tile).findByRole('figure', { name: /head to head/i })
    const leaderboard = within(tile).getByRole('table', { name: 'Leaderboard' })
    expect(before(score, measures)).toBe(true)
    expect(before(measures, bar)).toBe(true)
    expect(before(bar, leaderboard)).toBe(true)
    // The win bar keeps its data and downloads (§11.7).
    expect(within(bar).getAllByRole('button', { name: /download/i }).length).toBeGreaterThan(0)
  })
})

describe('the Games, opened', () => {
  const SWAPPED = { white_agent: BLACK, black_agent: WHITE }
  const pair: ExperimentGame[] = [
    experimentGame({
      id: '00000000-0000-4000-8000-000000000001',
      pair: 1,
      status: 'finished',
      result: '0-1',
      termination: 'checkmate',
    }),
    experimentGame({
      ...SWAPPED,
      id: '00000000-0000-4000-8000-000000000002',
      pair: 1,
      status: 'finished',
      result: '1/2-1/2',
      termination: 'stalemate',
    }),
  ]

  async function openGames(): Promise<void> {
    server.use(http.get('/api/experiments/:id/games', () => HttpResponse.json(pair)))
    open('games')
    await screen.findAllByRole('link', { name: /^Game \d+$/ })
  }

  it('switches between Final mix’s "Mini matches" and "One row per game"', async () => {
    await openGames()

    const views = screen.getByRole('group', { name: 'Show the games as' })
    expect(
      within(views)
        .getAllByRole('button')
        .map((button) => [button.textContent, button.getAttribute('aria-pressed')]),
    ).toEqual([
      ['Mini matches', 'true'],
      ['One row per game', 'false'],
    ])
  })

  it('puts each Agent’s piece and points above and below its board, then the ending', async () => {
    await openGames()

    // Game 1: gpt-test (White) lost to claude-test (Black) by checkmate.
    expect(screen.getByRole('group', { name: 'Game 1' })).toHaveTextContent(
      /^Black: ♚claude-test1.*White: ♔gpt-test0claude-test won by checkmate/,
    )
    // Game 2 was drawn: half a point each.
    expect(screen.getByRole('group', { name: 'Game 2' })).toHaveTextContent(
      /^Black: ♚gpt-test½.*White: ♔claude-test½Draw by stalemate/,
    )
  })

  it('heads each mini match with its two Agents and the score between them', async () => {
    await openGames()

    const match = screen.getByRole('listitem', { name: 'Mini match 1' })
    expect(within(match).getByText('½ : 1½')).toBeInTheDocument()
  })
})

describe('the play quality, opened', () => {
  it('keeps the three graphs, each titled with its finding', async () => {
    const tile = await openedTile('quality', /accurately/)

    const titles = await within(tile).findAllByRole('heading', { level: 3 })
    expect(titles.map((title) => title.textContent)).toEqual([
      expect.stringMatching(/blunder|bad moves|evenly/i),
      'Accuracy of every game so far',
      expect.stringMatching(/illegal/i),
    ])
  })
})

describe('the tool use, opened', () => {
  async function routineOf(name: string): Promise<HTMLElement> {
    return screen.findByRole('region', { name: `The usual routine of ${name}` })
  }

  it('says what the heatmap shows in Final mix’s words', async () => {
    open('tools')

    expect(
      await screen.findByText(/^How many times each tool is used per turn\. Brighter means more\./),
    ).toBeInTheDocument()
  })

  it('shows the usual routine as steps joined by "then", with its share of the turns', async () => {
    open('tools')

    const routine = await routineOf(WHITE.model)
    // The usual routine's steps come first; each other routine has its own below.
    const steps = nth(within(routine).getAllByRole('list', { name: 'Steps' }), 0)
    expect(
      within(steps)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Play'])
    expect(routine).toHaveTextContent('In 50.0% of its turns (3 of 6)')
  })

  it('shows the other routines as smaller rows of steps', async () => {
    open('tools')

    const others = within(await routineOf(WHITE.model)).getByRole('list', {
      name: `Other routines of ${WHITE.model}`,
    })
    const first = nth(within(others).getAllByRole('listitem', { name: /routine/ }), 0)
    expect(
      within(first)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['See the board', 'thenPlay'])
    expect(first).toHaveTextContent('33.3% (2 of 6)')
  })
})

describe('the cost, opened', () => {
  it('says what the rest of the queued games will cost at this pace', async () => {
    open('cost')

    // $0.4213 over 4 played or aborted Games, for the 2 queued or running.
    expect(
      await screen.findByText('At this pace the remaining 2 games cost about $0.21.'),
    ).toBeInTheDocument()
  })

  it('shows the spend on a 16px meter, then a bar per Agent, then the tables', async () => {
    open('cost')

    const spent = await screen.findByText('$0.4213 of the $10.00 spending cap (4.2%)')
    const bars = screen.getByRole('list', { name: 'Spend by agent' })
    expect(
      within(bars)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([`${WHITE.model}$0.2120`, `${BLACK.model}$0.2093`])
    const table = screen.getByRole('table', { name: 'Cost by agent' })
    expect(before(spent, bars)).toBe(true)
    expect(before(bars, table)).toBe(true)
    expect(screen.getByRole('table', { name: 'Cost by game' })).toBeInTheDocument()
  })
})
