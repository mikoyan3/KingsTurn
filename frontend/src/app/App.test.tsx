import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { setPrefersDark } from '@/test/matchMedia.ts'
import { server } from '@/test/server.ts'
import { App } from './App.tsx'

function renderApp(path = '/') {
  // The app uses the browser's URL, which jsdom keeps between tests: start every test at home.
  window.history.pushState({}, '', path)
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

describe('API health indicator', () => {
  it('shows the API version when the health check succeeds', async () => {
    renderApp()

    expect(await screen.findByText('API online — v1.2.3 (test)')).toBeInTheDocument()
  })

  it('tolerates fields it does not know about', async () => {
    server.use(
      http.get('/api/health', () =>
        HttpResponse.json({ status: 'ok', version: '2.0.0', environment: 'dev', database: 'ok' }),
      ),
    )

    renderApp()

    expect(await screen.findByText('API online — v2.0.0 (dev)')).toBeInTheDocument()
  })

  it('reports the API as unreachable when the health check fails', async () => {
    server.use(http.get('/api/health', () => new HttpResponse(null, { status: 503 })))

    renderApp()

    expect(await screen.findByText(/API unreachable: .*503/)).toBeInTheDocument()
  })
})

describe('Game queue in the top bar', () => {
  it.each(['/', '/harnesses', '/models', '/spending', '/compare'])(
    'opens from the bar on %s, with its Stop control',
    async (path) => {
      const user = userEvent.setup()
      renderApp(path)
      const bar = screen.getByRole('banner')

      await user.click(await within(bar).findByRole('button', { name: 'Game queue: Idle' }))

      const queue = await screen.findByRole('region', { name: 'Game queue' })
      expect(within(queue).getByText('No game running')).toBeInTheDocument()
      expect(
        within(queue).getByRole('button', { name: 'Stop after the current game' }),
      ).toBeInTheDocument()
    },
  )
})

describe('top bar', () => {
  it('has the app name, which leads home', () => {
    renderApp()

    const bar = screen.getByRole('banner')
    expect(within(bar).getByRole('link', { name: 'KingsTurn' })).toHaveAttribute('href', '/')
  })

  it('shows an icon and a name for each page', () => {
    renderApp()

    const nav = screen.getByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Home',
      'Experiments',
      'Compare',
      'AI setups',
      'Models',
      'Spending',
      'How it works',
    ])
    for (const link of links) {
      expect(link.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    }
  })

  it('marks Experiments as the current page inside an Experiment', async () => {
    renderApp('/experiments/new')

    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Experiments' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
  })
})

describe('theme switch', () => {
  it('opens dark on a first visit', () => {
    renderApp()

    expect(document.documentElement).toHaveClass('dark')
    const theme = screen.getByRole('group', { name: 'Theme' })
    expect(within(theme).getByRole('button', { name: 'Dark' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('switches to light and remembers it for the next visit', async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp()

    await user.click(screen.getByRole('button', { name: 'Light' }))

    expect(document.documentElement).not.toHaveClass('dark')
    expect(screen.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true')
    unmount()
    renderApp()
    expect(document.documentElement).not.toHaveClass('dark')
    expect(screen.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('follows the operating system on System, also when it changes', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.click(screen.getByRole('button', { name: 'System' }))
    expect(document.documentElement).not.toHaveClass('dark')

    act(() => {
      setPrefersDark(true)
    })
    expect(document.documentElement).toHaveClass('dark')
  })
})

describe('navigation', () => {
  it('opens on Home', () => {
    renderApp()

    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { current: 'page' })).toHaveTextContent('Home')
  })

  // Home's h1 is its headline (#256): with no Game played yet, it says so.
  it.each([
    ['Home', 'No game has been played yet'],
    ['AI setups', 'AI setups'],
    ['Models', 'Models'],
    ['Spending', 'Spending'],
    ['Experiments', 'Experiments'],
  ])('reaches the %s screen from the navigation', async (screenName, heading) => {
    const user = userEvent.setup()
    renderApp()
    const nav = screen.getByRole('navigation', { name: 'Main' })

    await user.click(within(nav).getByRole('link', { name: screenName }))

    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: screenName })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('shows a loading state inside the app frame while the Game viewer loads on demand', async () => {
    // The viewer's module is held back until the test lets it arrive, so the loading state is seen
    // however fast or slow the machine imports it. The module itself is imported up front: once
    // released, it arrives at once instead of being transformed against `findBy…`'s timeout.
    vi.resetModules()
    const viewer = await vi.importActual<typeof import('@/features/games')>('@/features/games')
    let arrive = () => {}
    const download = new Promise<typeof viewer>((resolve) => {
      arrive = () => resolve(viewer)
    })
    vi.doMock('@/features/games', () => download)
    onTestFinished(() => vi.doUnmock('@/features/games'))
    // The Game itself never arrives, so what follows the loading state is the viewer's own wait.
    server.use(http.get('/api/games/:gameId', () => new Promise<never>(() => {})))
    const FreshApp = (await import('./App.tsx')).App
    window.history.pushState({}, '', '/games/g-1')
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(<FreshApp queryClient={queryClient} />)

    const main = screen.getByRole('main')
    expect(within(main).getByRole('status')).toHaveTextContent('Loading…')
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()

    arrive()

    expect(await within(main).findByText('Loading the game…')).toBeInTheDocument()
    expect(within(main).queryByText('Loading…')).not.toBeInTheDocument()
    // The budget is for transforming the whole games feature after `resetModules` (several seconds
    // on a loaded dev machine), not for any wait the assertions make: those are held by `arrive`.
  }, 30_000)

  it('keeps the app frame and offers a reload when the Game viewer cannot be downloaded', async () => {
    // E.g. a tab left open across a deploy asks for a chunk that no longer exists.
    vi.doMock('@/features/games', () => {
      throw new Error('Failed to fetch dynamically imported module')
    })
    onTestFinished(() => vi.doUnmock('@/features/games'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const FreshApp = await freshApp()
    window.history.pushState({}, '', '/games/g-1')
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(<FreshApp queryClient={queryClient} />)

    const main = screen.getByRole('main')
    expect(await within(main).findByRole('alert')).toHaveTextContent('Could not load this screen.')
    expect(within(main).getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  })

  it('loads no page with the board or chart libraries, except on demand', async () => {
    // The app's own modules import every page; a library that arrives with them is in the first
    // download of every page (issue #129).
    const loaded: string[] = []
    vi.doMock('react-chessboard', () => {
      loaded.push('react-chessboard')
      return {}
    })
    vi.doMock('recharts', () => {
      loaded.push('recharts')
      return {}
    })
    onTestFinished(() => {
      vi.doUnmock('react-chessboard')
      vi.doUnmock('recharts')
    })

    await freshApp()

    expect(loaded).toEqual([])
  }, 30_000)

  it('opens the Compare screen from the top bar', async () => {
    const user = userEvent.setup()
    renderApp()
    const nav = screen.getByRole('navigation', { name: 'Main' })

    await user.click(within(nav).getByRole('link', { name: 'Compare' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Compare' })).toBeInTheDocument()
  })
})
