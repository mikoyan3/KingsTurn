import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { idleQueue } from '@/test/fixtures/queue.ts'
import { server } from '@/test/server.ts'
import type { QueueStatus } from './api.ts'
import { QueueMenu } from './QueueMenu.tsx'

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

function renderMenu(status: QueueStatus) {
  server.use(http.get('/api/queue', () => HttpResponse.json(status)))
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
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
    ['a queue asked to stop', { ...running, stop_requested: true }, 'Stopping'],
    ['a stopped queue', { ...idleQueue, queued: 2, stop_requested: true }, 'Stopped · 2 queued'],
    ['a held queue', { ...idleQueue, queued: 2, held_reason: HELD_REASON }, 'Held · 2 queued'],
  ] as const)('sums up %s in a word', async (_case, status, summary) => {
    renderMenu(status)

    expect(await screen.findByRole('button', { name: `Game queue: ${summary}` })).toHaveTextContent(
      summary,
    )
  })

  it('opens to the full status with its reason and the Stop control', async () => {
    const user = userEvent.setup()
    renderMenu({ ...running, held_reason: HELD_REASON })

    await user.click(await screen.findByRole('button', { name: /^Game queue/ }))

    const queue = await screen.findByRole('region', { name: 'Game queue' })
    expect(queue).toHaveTextContent(`Queue held: ${HELD_REASON}`)
    expect(screen.getByRole('button', { name: 'Stop after the current game' })).toBeInTheDocument()
  })

  it('says when the status cannot be read', async () => {
    server.use(http.get('/api/queue', () => new HttpResponse(null, { status: 503 })))
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <QueueMenu />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(
      await screen.findByRole('button', { name: 'Game queue: Unavailable' }),
    ).toBeInTheDocument()
  })
})
