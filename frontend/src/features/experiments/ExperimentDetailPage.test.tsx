import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import { EXPERIMENT_POLL_MS } from './api.ts'
import { baseline, baselineGames, estimate, fresh } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { nth } from '@/test/nth.ts'
import { recordRequests, server } from '@/test/server.ts'

// The default handlers (`@/test/server.ts`) serve `baseline` and its Games (`baselineGames`).
function openBaseline() {
  window.history.pushState({}, '', `/experiments/${baseline.id}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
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
  it('shows the spend against the Spending cap and the Agents with their Harness versions', async () => {
    openBaseline()

    expect(await screen.findByRole('heading', { level: 1, name: 'Baseline' })).toBeInTheDocument()
    expect(screen.getByText('$0.4213 of $10.00', { exact: false })).toBeInTheDocument()
    const agents = await screen.findByRole('table', { name: 'Agents' })
    expect(within(agents).getByRole('rowheader', { name: WHITE.name })).toBeInTheDocument()
    expect(within(agents).getAllByRole('cell', { name: 'baseline v1' })).toHaveLength(2)
  })

  it('lists the Games, each linking to the Game viewer', async () => {
    openBaseline()

    await userEvent.click(await screen.findByRole('tab', { name: 'Games' }))

    const games = await screen.findByRole('table', { name: 'Games' })
    const links = within(games).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      baselineGames.map((game) => `/games/${game.id}`),
    )
    expect(nth(within(games).getAllByRole('row'), 1)).toHaveTextContent(
      `${WHITE.name}${BLACK.name}Finished0-1 (checkmate)`,
    )
  })

  it('queues N Game pairs between two of its Agents', async () => {
    const queued = acceptQueueing()
    const requests = recordRequests()
    openBaseline()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', { name: 'Games' }))

    const pairs = screen.getByLabelText('Game pairs per pairing')
    await user.clear(pairs)
    await user.type(pairs, '3')
    await user.selectOptions(screen.getByLabelText('Pairings'), 'Two Agents')
    await user.selectOptions(screen.getByLabelText('First Agent'), WHITE.name)
    await user.selectOptions(screen.getByLabelText('Second Agent'), BLACK.name)
    expect(await screen.findByRole('status', { name: 'Pre-start estimate' })).toHaveTextContent(
      '2 Games: about $1.23',
    )
    await user.click(screen.getByRole('button', { name: 'Queue Game pairs' }))

    expect(await screen.findByText('Queued 2 Games.')).toBeInTheDocument()
    expect(queued).toEqual([{ pairs: 3, agent_ids: [WHITE.id, BLACK.id] }])
    expect(
      requests.filter((r) => r === `GET /api/experiments/${baseline.id}/games`).length,
    ).toBeGreaterThan(1)
  })

  it('queues a round-robin among every Agent by default', async () => {
    const queued = acceptQueueing()
    openBaseline()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', { name: 'Games' }))

    await user.click(screen.getByRole('button', { name: 'Queue Game pairs' }))

    await screen.findByText('Queued 2 Games.')
    expect(queued).toEqual([{ pairs: 1 }])
  })

  it('re-reads an active Experiment and its Games every poll', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    openBaseline()
    await userEvent.click(await screen.findByRole('tab', { name: 'Games' }))
    await screen.findByRole('table', { name: 'Games' })
    const requests = recordRequests()

    await act(() => vi.advanceTimersByTimeAsync(EXPERIMENT_POLL_MS))

    expect(requests.sort()).toEqual([
      `GET /api/experiments/${baseline.id}`,
      `GET /api/experiments/${baseline.id}/games`,
    ])
  })

  it('does not offer to queue Game pairs in an Experiment of one Agent', async () => {
    window.history.pushState({}, '', `/experiments/${fresh.id}`)
    render(<App queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} />)
    await userEvent.click(await screen.findByRole('tab', { name: 'Games' }))

    expect(screen.getByRole('button', { name: 'Queue Game pairs' })).toBeDisabled()
    expect(screen.getByRole('status', { name: 'Pre-start estimate' })).toHaveTextContent(
      'Game pairs need two different Agents',
    )
  })

  it('has Results and Cost tabs, filled by later work', async () => {
    openBaseline()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('tab', { name: 'Results' }))
    expect(screen.getByRole('tabpanel')).toHaveTextContent('To come')
    await user.click(screen.getByRole('tab', { name: 'Cost' }))
    expect(screen.getByRole('tabpanel')).toHaveTextContent('To come')
  })
})
