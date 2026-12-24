import { QueryClient } from '@tanstack/react-query'
import { render, type RenderResult } from '@testing-library/react'
import { App } from '@/app/App.tsx'

/** A query client as the tests use it: a failed request shows its error at once, without retries. */
export function testQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

/**
 * Opens the app at `address`, which jsdom would otherwise keep from the test before. `Root` is the
 * App of a fresh module registry, for a test that watches what a screen loads.
 */
export function openAt(
  address: string,
  Root: typeof App = App,
): RenderResult & { queryClient: QueryClient } {
  window.history.pushState({}, '', address)
  const queryClient = testQueryClient()
  return { ...render(<Root queryClient={queryClient} />), queryClient }
}
