import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import { baseline, baselineGames, fresh } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'
import type { Experiment } from './api.ts'

const OVERVIEW = `/experiments/${baseline.id}`

// The default handlers (`@/test/server.ts`) serve `baseline`, its Games and its results.
function open(path: string) {
  window.history.pushState({}, '', path)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

function tile(topic: string): HTMLElement {
  return within(screen.getByRole('list', { name: 'Overview' })).getByRole('group', { name: topic })
}

/** The link that opens the tile about `topic`, once the overview is shown. */
async function tileLink(topic: string): Promise<HTMLElement> {
  await screen.findByRole('list', { name: 'Overview' })
  return within(within(tile(topic)).getByRole('heading')).getByRole('link')
}

function serveExperiment(change: Partial<Experiment>): void {
  server.use(http.get('/api/experiments/:id', () => HttpResponse.json({ ...baseline, ...change })))
}

describe('the overview of an Experiment', () => {
  it('titles each tile with its main finding', async () => {
    open(OVERVIEW)

    const findings = {
      'Who is ahead': 'claude-test is ahead so far',
      Games: '3 of 6 games played so far',
      'Play quality': 'gpt-test plays more accurately so far',
      'Tool use': 'gpt-test makes more tool calls per turn so far',
      Cost: '$0.4213 spent so far',
    }
    await screen.findByRole('link', { name: findings['Who is ahead'] })
    for (const [topic, finding] of Object.entries(findings)) {
      expect(within(tile(topic)).getByRole('heading')).toHaveTextContent(finding)
    }
  })

  it('puts two Agents on a scoreboard with the score between them', async () => {
    open(OVERVIEW)

    const scoreboard = await screen.findByRole('region', { name: 'Scoreboard' })
    expect(await within(scoreboard).findByText('1 : 2')).toBeInTheDocument()
    const white = within(scoreboard).getByRole('group', { name: WHITE.name })
    expect(white).toHaveTextContent(WHITE.model)
    expect(white).toHaveTextContent('73% accuracy')
    // Each plays another Model: the setup is in the drawer, not on the scoreboard (#257).
    expect(white).not.toHaveTextContent('baseline v1')
  })

  it('names each setup on the scoreboard when both Agents play the same Model', async () => {
    serveExperiment({
      agents: baseline.agents.map((agent) => ({ ...agent, model: WHITE.model })),
    })
    open(OVERVIEW)

    const scoreboard = await screen.findByRole('region', { name: 'Scoreboard' })
    expect(await within(scoreboard).findByText('baseline v1 · 73% accuracy')).toBeInTheDocument()
  })

  it('mentions the Games that await the Referee', async () => {
    server.use(
      http.get('/api/experiments/:id/results', () =>
        HttpResponse.json({ ...baselineResults, games_awaiting_evaluation: 2 }),
      ),
    )
    open(OVERVIEW)

    expect(await screen.findByText(/^2 finished Games await the Referee/)).toBeInTheDocument()
  })

  it('links the Games played last to the Game viewer', async () => {
    open(OVERVIEW)

    const link = await screen.findByRole('link', { name: /^Game 1:/ })

    expect(link).toHaveAttribute('href', `/games/${nth(baselineGames, 0).id}`)
  })

  it('shows the position each Game played last reached as a small picture', async () => {
    open(OVERVIEW)

    const games = await screen.findByRole('list', { name: 'Mini matches started last' })
    const picture = within(games).getByRole('img', { name: 'Game 1: final position' })

    // Fool's mate: all 32 pieces still on the board, Black's queen on h4.
    const pieces = [...picture.querySelectorAll('[data-piece]')]
    expect(pieces).toHaveLength(32)
    expect(pieces.find((piece) => piece.getAttribute('data-square') === 'h4')).toHaveAttribute(
      'data-piece',
      'q',
    )
    expect(picture.querySelectorAll('[data-square-colour]')).toHaveLength(64)
  })

  it('draws the pictures without loading the board library', async () => {
    const loaded: string[] = []
    vi.doMock('react-chessboard', () => {
      loaded.push('react-chessboard')
      return {}
    })
    onTestFinished(() => vi.doUnmock('react-chessboard'))
    vi.resetModules()
    const { App: FreshApp } = await import('@/app/App.tsx')
    window.history.pushState({}, '', OVERVIEW)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<FreshApp queryClient={queryClient} />)

    expect(await screen.findByRole('img', { name: 'Game 1: final position' })).toBeInTheDocument()
    expect(loaded).toEqual([])
  }, 30_000)

  it('keeps the rest when the results cannot be loaded, and says so once', async () => {
    server.use(
      http.get('/api/experiments/:id/results', () => problem(503, 'no_database', 'No database.')),
    )
    open(OVERVIEW)

    expect(await screen.findByRole('alert')).toHaveTextContent('The results could not be loaded')
    expect(within(tile('Who is ahead')).getByRole('heading')).toHaveTextContent('Who is ahead')
    expect(await screen.findByRole('link', { name: /^Game 1:/ })).toBeInTheDocument()
  })

  it('shows the Agents and their setups on request', async () => {
    open(OVERVIEW)

    await userEvent.click(await screen.findByRole('button', { name: 'Agents and setups' }))

    const agents = await screen.findByRole('table', { name: 'Agents' })
    expect(within(agents).getByRole('rowheader', { name: WHITE.name })).toBeInTheDocument()
    expect(within(agents).getByRole('rowheader', { name: BLACK.name })).toBeInTheDocument()
    expect(within(agents).getAllByRole('cell', { name: 'baseline v1' })).toHaveLength(2)
  })
})

describe('an Experiment without finished Games', () => {
  const none = { queued: 0, running: 0, finished: 0, aborted: 0 }
  const idle = { status: 'new', spend_usd: '0' } as const

  it('says to play games, and leads to the form', async () => {
    serveExperiment({ ...idle, games: none })
    open(OVERVIEW)

    expect(await screen.findByText(/^No games yet\. Play games in pairs/)).toBeInTheDocument()
    expect(screen.getByText('No score between them yet')).toBeInTheDocument()
    await userEvent.click(within(tile('Who is ahead')).getByRole('link', { name: 'Play games' }))

    expect(await screen.findByRole('form', { name: 'Queue Game pairs' })).toBeInTheDocument()
  })

  it('says to wait while Games are queued or running', async () => {
    serveExperiment({ ...idle, status: 'active', games: { ...none, queued: 2 } })
    open(OVERVIEW)

    expect(
      await screen.findByText('Results appear here once the first game has finished.'),
    ).toBeInTheDocument()
  })

  it('says that every Game was aborted', async () => {
    serveExperiment({ ...idle, status: 'idle', games: { ...none, aborted: 2 } })
    open(OVERVIEW)

    expect(await screen.findByText(/^Every game was aborted/)).toBeInTheDocument()
  })

  it('says that a single Agent needs an opponent', async () => {
    open(`/experiments/${fresh.id}`)

    expect(await screen.findByText(/needs at least two agents/)).toBeInTheDocument()
    expect(
      within(tile('Who is ahead')).getByRole('link', { name: 'New experiment' }),
    ).toHaveAttribute('href', '/experiments/new')
  })
})

describe('opening a tile', () => {
  it('gives it its own address and full size, with the focus on its title', async () => {
    open(OVERVIEW)

    await userEvent.click(await tileLink('Cost'))

    expect(window.location.pathname).toBe(`${OVERVIEW}/cost`)
    expect(await screen.findByRole('table', { name: 'Cost by Agent' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: '$0.4213 spent so far' })).toHaveFocus()
    expect(screen.queryByRole('list', { name: 'Overview' })).not.toBeInTheDocument()
  })

  it.each([
    ['Escape', () => userEvent.keyboard('{Escape}')],
    [
      'Back to overview',
      () => userEvent.click(screen.getByRole('link', { name: 'Back to overview' })),
    ],
    [
      'the browser’s Back',
      () => {
        window.history.back()
        return Promise.resolve()
      },
    ],
  ])('closes with %s, and returns the focus to the tile', async (_name, close) => {
    open(OVERVIEW)
    await userEvent.click(await tileLink('Tool use'))
    await screen.findByRole('heading', { name: 'Usual routines' })

    await close()

    await screen.findByRole('list', { name: 'Overview' })
    expect(window.location.pathname).toBe(OVERVIEW)
    expect(await tileLink('Tool use')).toHaveFocus()
  })

  it('opened and closed leaves one step back to the page before', async () => {
    open('/experiments')
    await userEvent.click(await screen.findByRole('link', { name: 'Baseline' }))
    await userEvent.click(await tileLink('Cost'))
    await userEvent.keyboard('{Escape}')
    await screen.findByRole('list', { name: 'Overview' })

    window.history.back()

    await waitFor(() => expect(window.location.pathname).toBe('/experiments'))
  })

  it('works from its address alone, where Escape shows the overview', async () => {
    open(`${OVERVIEW}/cost`)
    await screen.findByRole('table', { name: 'Cost by Agent' })

    await userEvent.keyboard('{Escape}')

    expect(await tileLink('Cost')).toHaveFocus()
    expect(window.location.pathname).toBe(OVERVIEW)
  })

  it('closes the drawer first when Escape is pressed in it', async () => {
    open(`${OVERVIEW}/cost`)
    await screen.findByRole('table', { name: 'Cost by Agent' })
    await userEvent.click(screen.getByRole('button', { name: 'Agents and setups' }))
    await screen.findByRole('table', { name: 'Agents' })

    await userEvent.keyboard('{Escape}')

    await waitFor(() =>
      expect(screen.queryByRole('table', { name: 'Agents' })).not.toBeInTheDocument(),
    )
    expect(window.location.pathname).toBe(`${OVERVIEW}/cost`)
  })

  it('shows the overview for an address that names no tile', async () => {
    open(`${OVERVIEW}/nothing`)

    expect(await screen.findByRole('list', { name: 'Overview' })).toBeInTheDocument()
    expect(window.location.pathname).toBe(OVERVIEW)
  })
})
