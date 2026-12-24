// Shared by the experiments feature's page tests: what the API serves, and Agents they make up.
import { http, HttpResponse } from 'msw/http'
import type { Experiment, ExperimentGame, ExperimentResults, LeaderboardRow } from './api.ts'
import { baseline } from '@/test/fixtures/experiments.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { server } from '@/test/server.ts'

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
