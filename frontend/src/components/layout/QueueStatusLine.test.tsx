import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { QUEUE_POLL_MS, type QueueStatus } from '@/api/queue.ts'
import { QueueStatusLine } from './QueueStatusLine.tsx'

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

const idle: QueueStatus = {
  running: null,
  queued: 0,
  spend_usd: '0',
  stop_requested: false,
  held_reason: null,
}

const HELD_REASON =
  "The Experiment's Spending cap would be exceeded: $6.00 spent + $4.53 estimated for the next Game > $10.00."

const held: QueueStatus = { ...idle, queued: 2, spend_usd: '6', held_reason: HELD_REASON }

/**
 * A faked API: `GET /api/queue` answers with `status`; the stop and resume controls answer with
 * the status they lead to, and later reads see it.
 */
function stubQueueApi(initial: QueueStatus) {
  let status = initial
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url === '/api/queue/stop-after-current' && init?.method === 'POST') {
      status = { ...status, stop_requested: true }
    } else if (url === '/api/queue/resume' && init?.method === 'POST') {
      status = { ...status, stop_requested: false }
    } else if (url !== '/api/queue') {
      return new Response(null, { status: 404 })
    }
    return Response.json(status)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderStatusLine() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <QueueStatusLine />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('the Game queue status line', () => {
  it('re-reads the status while a Game runs, but not while a stopped queue waits', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    stubQueueApi(busy)
    renderStatusLine()
    await screen.findByText('3 queued')
    // Counts the reads of whichever faked API is current.
    const reads = () => vi.mocked(globalThis.fetch).mock.calls.length
    const readsAfter = async (ms: number) => {
      const before = reads()
      await act(() => vi.advanceTimersByTimeAsync(ms))
      return reads() - before
    }

    expect(await readsAfter(QUEUE_POLL_MS)).toBe(1)

    const stopped = { ...busy, running: null, stop_requested: true }
    stubQueueApi(stopped)
    await act(() => vi.advanceTimersByTimeAsync(QUEUE_POLL_MS))
    await screen.findByText('Stopping after current Game')

    expect(await readsAfter(QUEUE_POLL_MS * 5)).toBe(0)
  })

  it('shows the running Game, the number queued and the spend so far', async () => {
    stubQueueApi(busy)

    renderStatusLine()

    const running = await screen.findByRole('link', {
      name: 'gpt-4.1-mini · native-bare-v2 vs Llama-3.3-70B-Instruct · native-bare-v2',
    })
    expect(running).toHaveAttribute('href', `/games/${RUNNING_GAME_ID}`)
    expect(screen.getByText('3 queued')).toBeInTheDocument()
    expect(screen.getByText('$12.35 spent')).toBeInTheDocument()
  })

  it('says when no Game is running', async () => {
    stubQueueApi(idle)

    renderStatusLine()

    expect(await screen.findByText('No Game running')).toBeInTheDocument()
    expect(screen.getByText('0 queued')).toBeInTheDocument()
    expect(screen.getByText('$0.0000 spent')).toBeInTheDocument()
  })

  it('asks the queue to stop after the current Game, and can resume it', async () => {
    const fetchMock = stubQueueApi(busy)
    const user = userEvent.setup()
    renderStatusLine()

    await user.click(await screen.findByRole('button', { name: 'Stop after current Game' }))

    expect(await screen.findByText('Stopping after current Game')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/queue/stop-after-current',
      expect.objectContaining({ method: 'POST' }),
    )

    await user.click(screen.getByRole('button', { name: 'Resume queue' }))

    expect(
      await screen.findByRole('button', { name: 'Stop after current Game' }),
    ).toBeInTheDocument()
  })

  it('says why the queue is held at a Spending cap', async () => {
    stubQueueApi(held)

    renderStatusLine()

    expect(await screen.findByRole('status')).toHaveTextContent(`Queue held: ${HELD_REASON}`)
  })

  it('does not re-read a queue held at a Spending cap: nothing changes while it waits', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const fetchMock = stubQueueApi(held)
    renderStatusLine()
    await screen.findByText('2 queued')
    const before = fetchMock.mock.calls.length

    await act(() => vi.advanceTimersByTimeAsync(QUEUE_POLL_MS * 5))

    expect(fetchMock.mock.calls.length - before).toBe(0)
  })

  it('says so when the queue status cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })))

    renderStatusLine()

    expect(await screen.findByText('Queue status unavailable')).toBeInTheDocument()
  })
})
