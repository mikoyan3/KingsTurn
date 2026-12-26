import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay } from 'msw'
import { http, HttpResponse } from 'msw/http'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { problem } from '@/test/fixtures/problems.ts'
import { idleQueue } from '@/test/fixtures/queue.ts'
import { recordRequests, server } from '@/test/server.ts'
import { QUEUE_POLL_MS, type QueueStatus } from './api.ts'
import { QueueStatusLine } from './QueueStatusLine.tsx'
import { fakePollTimers } from '@/test/fakeTimers.ts'
import { openAt, testQueryClient } from '@/test/openAt.tsx'

const RUNNING_GAME_ID = '7acd8aa7-192a-42f2-8490-11110714eb34'

const busy: QueueStatus = {
  running: {
    id: RUNNING_GAME_ID,
    white_agent: 'gpt-4.1-mini · native-bare-v2',
    black_agent: 'Llama-3.3-70B-Instruct · native-bare-v2',
  },
  queued: 3,
  spend_usd: '12.3456789',
  stop_requested: false,
  held_reason: null,
}

const HELD_REASON =
  "The Experiment's Spending cap would be exceeded: $6.00 spent + $4.53 estimated for the next Game > $10.00."

const held: QueueStatus = { ...idleQueue, queued: 2, spend_usd: '6', held_reason: HELD_REASON }

/**
 * Serves `initial` as `GET /api/queue`; the stop and resume controls answer with the status they
 * lead to, and later reads see it.
 */
function serveQueue(initial: QueueStatus) {
  let status = initial
  server.use(
    http.get('/api/queue', () => HttpResponse.json(status)),
    http.post('/api/queue/stop-after-current', () => {
      status = { ...status, stop_requested: true }
      return HttpResponse.json(status)
    }),
    http.post('/api/queue/resume', () => {
      status = { ...status, stop_requested: false }
      return HttpResponse.json(status)
    }),
  )
}

/** Opens the Game queue from the top bar, as on any page, and returns the status it shows. */
async function openQueueFromBar(user: ReturnType<typeof userEvent.setup>) {
  const bar = screen.getByRole('banner')
  await user.click(await within(bar).findByRole('button', { name: /^Game queue/ }))
  return screen.findByRole('region', { name: 'Game queue' })
}

function renderStatusLine() {
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <MemoryRouter>
        <QueueStatusLine />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function poll(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms))
}

describe('the Game queue status line', () => {
  it('re-reads the status every poll while a Game runs', async () => {
    fakePollTimers()
    serveQueue(busy)
    renderStatusLine()
    await screen.findByText('3 queued')
    const requests = recordRequests()

    await poll(QUEUE_POLL_MS)

    expect(requests).toEqual(['GET /api/queue'])
  })

  it('stops re-reading once the queue is stopped and no Game runs', async () => {
    fakePollTimers()
    serveQueue(busy)
    renderStatusLine()
    await screen.findByText('3 queued')
    serveQueue({ ...busy, running: null, stop_requested: true })
    await poll(QUEUE_POLL_MS)
    await screen.findByText('Queue stopped: no game starts until you resume it')
    const requests = recordRequests()

    await poll(QUEUE_POLL_MS * 5)

    expect(requests).toEqual([])
  })

  it('shows the running Game, the number queued and the spend so far', async () => {
    serveQueue(busy)

    renderStatusLine()

    const running = await screen.findByRole('link', {
      name: 'gpt-4.1-mini · native-bare-v2 vs Llama-3.3-70B-Instruct · native-bare-v2',
    })
    expect(running).toHaveAttribute('href', `/games/${RUNNING_GAME_ID}`)
    expect(screen.getByText('3 queued')).toBeInTheDocument()
    expect(screen.getByText('$12.35 spent')).toBeInTheDocument()
  })

  it('says when no Game is running', async () => {
    renderStatusLine()

    expect(await screen.findByText('No game running')).toBeInTheDocument()
    expect(screen.getByText('0 queued')).toBeInTheDocument()
    expect(screen.getByText('$0.0000 spent')).toBeInTheDocument()
  })

  it('asks the queue to stop after the current Game', async () => {
    serveQueue(busy)
    const requests = recordRequests()
    const user = userEvent.setup()
    renderStatusLine()

    await user.click(await screen.findByRole('button', { name: 'Stop after the current game' }))

    expect(await screen.findByText('Stopping after the current game')).toBeInTheDocument()
    expect(requests).toContain('POST /api/queue/stop-after-current')
  })

  it('says that the queue is stopped, not stopping, when no Game is running', async () => {
    serveQueue({ ...busy, running: null, stop_requested: true })

    renderStatusLine()

    const stopped = await screen.findByText('Queue stopped: no game starts until you resume it')
    expect(stopped).toHaveRole('status')
    expect(screen.queryByText('Stopping after the current game')).not.toBeInTheDocument()
  })

  it('groups a large number of waiting Games', async () => {
    serveQueue({ ...busy, queued: 1200 })

    renderStatusLine()

    expect(await screen.findByText('1,200 queued')).toBeInTheDocument()
  })

  it('says that it is loading', async () => {
    server.use(http.get('/api/queue', () => delay('infinite')))

    renderStatusLine()

    expect(await screen.findByRole('status')).toHaveTextContent('Loading the game queue…')
  })

  it('keeps the last answer when a later read fails', async () => {
    fakePollTimers()
    serveQueue(busy)
    renderStatusLine()
    await screen.findByText('3 queued')
    server.use(http.get('/api/queue', () => problem(500, 'internal_error', 'Unexpected error')))
    const requests = recordRequests()

    await poll(QUEUE_POLL_MS)

    // The next poll goes out only once the failed one is over.
    await poll(QUEUE_POLL_MS)
    expect(requests).toEqual(['GET /api/queue', 'GET /api/queue'])
    expect(screen.getByText('3 queued')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('resumes a queue that was asked to stop', async () => {
    serveQueue({ ...busy, stop_requested: true })
    const requests = recordRequests()
    const user = userEvent.setup()
    renderStatusLine()

    await user.click(await screen.findByRole('button', { name: 'Resume queue' }))

    expect(
      await screen.findByRole('button', { name: 'Stop after the current game' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Stopping after the current game')).not.toBeInTheDocument()
    expect(requests).toContain('POST /api/queue/resume')
  })

  it('says why the queue is held at a Spending cap', async () => {
    serveQueue(held)

    renderStatusLine()

    expect(await screen.findByText(`Queue held: ${HELD_REASON}`)).toHaveRole('status')
  })

  it('does not re-read a queue held at a Spending cap: nothing changes while it waits', async () => {
    fakePollTimers()
    serveQueue(held)
    renderStatusLine()
    await screen.findByText('2 queued')
    const requests = recordRequests()

    await poll(QUEUE_POLL_MS * 5)

    expect(requests).toEqual([])
  })

  it('says so when the queue could not be stopped', async () => {
    server.use(
      http.get('/api/queue', () => HttpResponse.json(busy)),
      http.post('/api/queue/stop-after-current', () =>
        problem(500, 'internal_error', 'Unexpected error'),
      ),
    )
    const user = userEvent.setup()
    openAt('/')
    const queue = await openQueueFromBar(user)

    await user.click(within(queue).getByRole('button', { name: 'Stop after the current game' }))

    expect(await within(queue).findByRole('alert')).toHaveTextContent(
      'The queue could not be stopped: Something went wrong on the server.',
    )
  })

  it('says so when the queue could not be resumed', async () => {
    server.use(
      http.get('/api/queue', () => HttpResponse.json({ ...busy, stop_requested: true })),
      http.post('/api/queue/resume', () => problem(500, 'internal_error', 'Unexpected error')),
    )
    const user = userEvent.setup()
    openAt('/')
    const queue = await openQueueFromBar(user)

    await user.click(within(queue).getByRole('button', { name: 'Resume queue' }))

    expect(await within(queue).findByRole('alert')).toHaveTextContent(
      'The queue could not be resumed: Something went wrong on the server.',
    )
  })

  it('says so when the queue status cannot be read', async () => {
    server.use(http.get('/api/queue', () => new HttpResponse(null, { status: 503 })))

    renderStatusLine()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^The game queue could not be loaded: .* Check that the API is running, then reload the page\.$/,
    )
  })
})
