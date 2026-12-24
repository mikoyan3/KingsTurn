// Shared by the experiments feature's page tests: opening a screen, what the API serves, the polls.
import { QueryClient } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import type { Experiment, ExperimentGame, ExperimentResults, LeaderboardRow } from './api.ts'
import { baseline } from '@/test/fixtures/experiments.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { server } from '@/test/server.ts'

/** Opens the app at `address`; returns its query client. */
export function openAt(address: string): QueryClient {
  window.history.pushState({}, '', address)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
  return queryClient
}

/** Serves `baseline` with `change` as the Experiment at any address. */
export function serveExperiment(change: Partial<Experiment>): void {
  server.use(http.get('/api/experiments/:id', () => HttpResponse.json({ ...baseline, ...change })))
}

export function serveGames(games: readonly ExperimentGame[]): void {
  server.use(http.get('/api/experiments/:id/games', () => HttpResponse.json(games)))
}

/** Serves `baselineResults` with `change` as the results of any Experiment. */
export function serveResults(change: Partial<ExperimentResults>): void {
  server.use(
    http.get('/api/experiments/:id/results', () =>
      HttpResponse.json({ ...baselineResults, ...change }),
    ),
  )
}

/**
 * Fakes the timer the polls run on until the test ends. `setTimeout` stays real, so `findBy…` and
 * `userEvent` still work.
 */
export function fakePollTimers(): void {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })
}

/** An Agent of a Model outside the Lineup, which has no display names; `n` (below 1000) is its id. */
export function offLineupAgent(n: number, model: string): LeaderboardRow['agent'] {
  return {
    id: `00000000-0000-4000-8000-000000000${String(n).padStart(3, '0')}`,
    name: `Agent ${String(n)}`,
    model,
    model_display_name: null,
    model_short_name: null,
  }
}
