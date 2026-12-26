import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { idleQueue } from '@/test/fixtures/queue.ts'
import { fakePollTimers } from '@/test/fakeTimers.ts'
import { recordRequests, server } from '@/test/server.ts'
import { QUEUE_POLL_MS, type QueueStatus } from './api.ts'
import { QueueMenu } from './QueueMenu.tsx'
import { testQueryClient } from '@/test/openAt.tsx'

const running: QueueStatus = {
  ...idleQueue,
  running: {
    id: '7acd8aa7-192a-42f2-8490-11110714eb34',
    white_agent: 'gpt-4.1-mini · a',
    black_agent: 'gpt-oss-120b · b',
  },
  queued: 3,
}

const HELD_REASON = "The Experiment's Spending cap would be exceeded."

function serveStatus(status: QueueStatus) {
  server.use(http.get('/api/queue', () => HttpResponse.json(status)))
}

function renderMenu() {
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <MemoryRouter>
        <QueueMenu />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('the Game queue in the top bar', () => {
  it.each([
    ['an idle queue', idleQueue, 'Idle'],
    ['a running Game', running, 'Running · 3 queued'],
    ['a long queue', { ...running, queued: 1200 }, 'Running · 1,200 queued'],
    ['a queue asked to stop', { ...running, stop_requested: true }, 'Stopping'],
    ['a stopped queue', { ...idleQueue, queued: 2, stop_requested: true }, 'Stopped · 2 queued'],
    ['a held queue', { ...idleQueue, queued: 2, held_reason: HELD_REASON }, 'Held · 2 queued'],
  ] as const)('sums up %s in a word', async (_case, status, summary) => {
    serveStatus(status)
    renderMenu()

    expect(await screen.findByRole('button', { name: `Game queue: ${summary}` })).toHaveTextContent(
      summary,
    )
  })

  it('opens to the full status with its reason and the Stop control', async () => {
    const user = userEvent.setup()
    serveStatus({ ...running, held_reason: HELD_REASON })
    renderMenu()

    await user.click(await screen.findByRole('button', { name: /^Game queue/ }))

    const queue = await screen.findByRole('region', { name: 'Game queue' })
    expect(queue).toHaveTextContent(`Queue held: ${HELD_REASON}`)
    expect(screen.getByRole('button', { name: 'Stop after the current game' })).toBeInTheDocument()
  })

  it('keeps the last answer when a later read fails', async () => {
    fakePollTimers()
    serveStatus(running)
    renderMenu()
    await screen.findByRole('button', { name: 'Game queue: Running · 3 queued' })
    server.use(http.get('/api/queue', () => new HttpResponse(null, { status: 503 })))
    const requests = recordRequests()

    // The second poll goes out only once the first, failed one is over.
    await act(() => vi.advanceTimersByTimeAsync(QUEUE_POLL_MS))
    await act(() => vi.advanceTimersByTimeAsync(QUEUE_POLL_MS))

    expect(requests).toHaveLength(2)
    expect(
      screen.getByRole('button', { name: 'Game queue: Running · 3 queued' }),
    ).toBeInTheDocument()
  })

  it('says when the status cannot be read', async () => {
    server.use(http.get('/api/queue', () => new HttpResponse(null, { status: 503 })))
    renderMenu()

    expect(
      await screen.findByRole('button', { name: 'Game queue: Unavailable' }),
    ).toBeInTheDocument()
  })
})
