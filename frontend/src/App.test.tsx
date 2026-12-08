import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from './App.tsx'

/** A faked API: `GET /api/health` answers with `health`, `GET /api/queue` with an idle queue. */
function stubFetch(health: Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      String(input) === '/api/queue'
        ? Response.json({
            running: null,
            queued: 0,
            spend_usd: '0',
            stop_requested: false,
            held_reason: null,
          })
        : health,
    ),
  )
}

function renderApp() {
  // The app uses the browser's URL, which jsdom keeps between tests: start every test at home.
  window.history.pushState({}, '', '/')
  // No retries in tests: a failed health check should show its error at once.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

/**
 * The App from a fresh module registry: its lazily loaded screens have not been loaded yet, whatever
 * earlier tests rendered, and modules mocked with `vi.doMock` apply.
 */
async function freshApp() {
  vi.resetModules()
  return (await import('./App.tsx')).App
}

const healthy = () => Response.json({ status: 'ok', version: '1.2.3', environment: 'test' })

describe('API health indicator', () => {
  it('shows the API version when the health check succeeds', async () => {
    stubFetch(healthy())

    renderApp()

    expect(await screen.findByText('API online — v1.2.3 (test)')).toBeInTheDocument()
  })

  it('tolerates fields it does not know about', async () => {
    stubFetch(Response.json({ status: 'ok', version: '2.0.0', environment: 'dev', database: 'ok' }))

    renderApp()

    expect(await screen.findByText('API online — v2.0.0 (dev)')).toBeInTheDocument()
  })

  it('reports the API as unreachable when the health check fails', async () => {
    stubFetch(new Response(null, { status: 503 }))

    renderApp()

    expect(await screen.findByText(/API unreachable: .*503/)).toBeInTheDocument()
  })
})

describe('Game queue status line', () => {
  it('is shown in the app shell', async () => {
    stubFetch(healthy())

    renderApp()

    const queue = await screen.findByRole('region', { name: 'Game queue' })
    expect(within(queue).getByText('No Game running')).toBeInTheDocument()
  })
})

describe('navigation', () => {
  it('opens on the Experiments screen', async () => {
    stubFetch(healthy())

    renderApp()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Experiments' }),
    ).toBeInTheDocument()
  })

  it.each(['Harnesses', 'Models', 'Spending', 'Experiments'])(
    'reaches the %s screen from the navigation',
    async (screenName) => {
      stubFetch(healthy())
      const user = userEvent.setup()
      renderApp()
      const nav = screen.getByRole('navigation', { name: 'Main' })

      await user.click(within(nav).getByRole('link', { name: screenName }))

      expect(screen.getByRole('heading', { level: 1, name: screenName })).toBeInTheDocument()
      expect(within(nav).getByRole('link', { name: screenName })).toHaveAttribute(
        'aria-current',
        'page',
      )
    },
  )

  it('shows a loading state inside the app frame while the Game viewer loads on demand', async () => {
    // The Game itself never arrives, so what follows the loading state is the viewer's own wait.
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) =>
        String(input).startsWith('/api/games/')
          ? new Promise(() => {})
          : Promise.resolve(healthy()),
      ),
    )
    const FreshApp = await freshApp()
    window.history.pushState({}, '', '/games/g-1')
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(<FreshApp queryClient={queryClient} />)

    const main = screen.getByRole('main')
    expect(within(main).getByRole('status')).toHaveTextContent('Loading…')
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    expect(await within(main).findByText('Loading the Game…')).toBeInTheDocument()
    expect(within(main).queryByText('Loading…')).not.toBeInTheDocument()
  })

  it('keeps the app frame and offers a reload when the Game viewer cannot be downloaded', async () => {
    // E.g. a tab left open across a deploy asks for a chunk that no longer exists.
    vi.doMock('@/pages/GameViewerPage.tsx', () => {
      throw new Error('Failed to fetch dynamically imported module')
    })
    onTestFinished(() => vi.doUnmock('@/pages/GameViewerPage.tsx'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubFetch(healthy())
    const FreshApp = await freshApp()
    window.history.pushState({}, '', '/games/g-1')
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(<FreshApp queryClient={queryClient} />)

    const main = screen.getByRole('main')
    expect(await within(main).findByRole('alert')).toHaveTextContent('Could not load this screen.')
    expect(within(main).getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  })

  it('shows "To come..." on the Compare screen', async () => {
    stubFetch(healthy())
    const user = userEvent.setup()
    renderApp()
    const nav = screen.getByRole('navigation', { name: 'Main' })

    await user.click(within(nav).getByRole('link', { name: 'Compare' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Compare' })).toBeInTheDocument()
    expect(screen.getByText('To come...')).toBeInTheDocument()
  })
})
