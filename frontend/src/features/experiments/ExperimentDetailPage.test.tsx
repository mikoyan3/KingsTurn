import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { EXPERIMENT_POLL_MS } from './api.ts'
import { fakePollTimers } from '@/test/fakeTimers.ts'
import { openAt } from '@/test/openAt.tsx'
import { baseline, baselineGames, estimate, fresh } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { recordRequests, server } from '@/test/server.ts'

// Loaded on demand by the Games tile; loading it here keeps the first test within its time (#270).
beforeAll(() => import('./components/MiniMatches.tsx'))

// The default handlers (`@/test/server.ts`) serve `baseline` and its Games (`baselineGames`).
function openBaseline(tile: '' | '/games' = '') {
  openAt(`/experiments/${baseline.id}${tile}`)
}

/** Answers both queueing routes; keeps the bodies `POST …/game-pairs` was sent. */
function acceptQueueing(): unknown[] {
  const bodies: unknown[] = []
  server.use(
    http.post('/api/experiments/:id/game-pairs/estimate', () => HttpResponse.json(estimate)),
    http.post('/api/experiments/:id/game-pairs', async ({ request }) => {
      bodies.push(await request.json())
      const games = [1, 2].map((n) => ({
        id: `00000000-0000-4000-8000-00000000f00${n}`,
        status: 'queued',
      }))
      return HttpResponse.json({ games }, { status: 201 })
    }),
  )
  return bodies
}

describe('Experiment detail', () => {
  it('shows the spend against the Spending cap', async () => {
    openBaseline()

    expect(await screen.findByRole('heading', { level: 1, name: 'Baseline' })).toBeInTheDocument()
    expect(screen.getByText('4.2% of the $10.00 spending cap')).toBeInTheDocument()
  })

  it.each([
    ['', '/api/experiments/:id', 'The experiment could not be loaded: '],
    ['/games', '/api/experiments/:id/games', 'The games could not be loaded: '],
  ] as const)('says what to do when "%s" cannot read %s', async (tile, path, words) => {
    server.use(http.get(path, () => problem(503, 'no_database', 'No database.')))
    openBaseline(tile)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(words)
    expect(alert).toHaveTextContent(/Check that the API is running, then reload the page\.$/)
  })

  it('downloads the Export bundle from the "Agents and setups" drawer', async () => {
    openBaseline()
    await userEvent.click(await screen.findByRole('button', { name: 'Agents and setups' }))

    const link = await screen.findByRole('link', { name: 'Download export bundle' })

    expect(link).toHaveAttribute('href', `/api/experiments/${baseline.id}/export`)
    expect(link).toHaveAttribute('download')
  })

  it('lists the Games, each linking to the Game viewer', async () => {
    openBaseline('/games')

    await screen.findByRole('form', { name: 'Queue game pairs' })

    const links = await screen.findAllByRole('link', { name: /^Game \d+$/ })
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      baselineGames.map((game) => `/games/${game.id}`),
    )
  })

  it('queues N Game pairs between two of its Agents', async () => {
    const queued = acceptQueueing()
    openBaseline('/games')
    const user = userEvent.setup()
    await screen.findByRole('form', { name: 'Queue game pairs' })

    const pairs = screen.getByLabelText('Game pairs per pairing')
    await user.clear(pairs)
    await user.type(pairs, '3')
    await user.selectOptions(screen.getByLabelText('Pairings'), 'Two agents')
    await user.selectOptions(screen.getByLabelText('First agent'), WHITE.name)
    await user.selectOptions(screen.getByLabelText('Second agent'), BLACK.name)
    expect(await screen.findByRole('status', { name: 'Pre-start estimate' })).toHaveTextContent(
      '2 games: about $1.23',
    )
    await user.click(screen.getByRole('button', { name: 'Queue game pairs' }))

    expect(await screen.findByText('Queued 2 games.')).toBeInTheDocument()
    expect(queued).toEqual([{ pairs: 3, agent_ids: [WHITE.id, BLACK.id] }])
  })

  it('reads the Games again once Game pairs are queued', async () => {
    // No poll is due, so only the queueing can ask for the Games.
    fakePollTimers()
    acceptQueueing()
    openBaseline('/games')
    await screen.findByRole('list', { name: 'Mini matches' })
    const requests = recordRequests()

    await userEvent.click(screen.getByRole('button', { name: 'Queue game pairs' }))

    await vi.waitFor(() => {
      expect(requests).toContain(`GET /api/experiments/${baseline.id}/games`)
    })
  })

  it('queues a round-robin among every Agent by default', async () => {
    const queued = acceptQueueing()
    openBaseline('/games')
    const user = userEvent.setup()
    await screen.findByRole('form', { name: 'Queue game pairs' })

    await user.click(screen.getByRole('button', { name: 'Queue game pairs' }))

    await screen.findByText('Queued 2 games.')
    expect(queued).toEqual([{ pairs: 1 }])
  })

  it('re-reads an active Experiment and its Games every poll', async () => {
    fakePollTimers()
    openBaseline('/games')
    await screen.findByRole('form', { name: 'Queue game pairs' })
    await screen.findByRole('list', { name: 'Mini matches' })
    const requests = recordRequests()

    await act(() => vi.advanceTimersByTimeAsync(EXPERIMENT_POLL_MS))

    expect(requests.sort()).toEqual([
      `GET /api/experiments/${baseline.id}`,
      `GET /api/experiments/${baseline.id}/games`,
    ])
  })

  it('does not offer to queue Game pairs in an Experiment of one Agent', async () => {
    openAt(`/experiments/${fresh.id}/games`)
    await screen.findByRole('form', { name: 'Queue game pairs' })

    expect(screen.getByRole('button', { name: 'Queue game pairs' })).toBeDisabled()
    expect(screen.getByRole('status', { name: 'Pre-start estimate' })).toHaveTextContent(
      'Game pairs need two different agents',
    )
  })
})
