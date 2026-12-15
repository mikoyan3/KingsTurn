import { http, HttpResponse } from 'msw/http'
import { setupServer } from 'msw/node'
import { onTestFinished } from 'vitest'
import { baseline, baselineGames, estimate, experiments } from './fixtures/experiments.ts'
import { baselineResults } from './fixtures/results.ts'
import { problem } from './fixtures/problems.ts'
import { startingValues, v1, v2 } from './fixtures/harnessVersions.ts'
import { healthy } from './fixtures/health.ts'
import { lineup } from './fixtures/models.ts'
import { idleQueue } from './fixtures/queue.ts'
import { baselineCost, spending } from './fixtures/spending.ts'
import { tools, toolSets } from './fixtures/toolSets.ts'

/**
 * The API every test starts from: healthy, with an idle queue, no finished Game for Home, two Experiments (the recorded Game's,
 * with its Games, and a new one), two Harness versions, the Tools with their presets and a Model lineup. A test overrides only what differs with `server.use(...)`;
 * `setup.ts` resets the overrides after each test. Paths are relative: MSW resolves them against jsdom's
 * `location`, as the browser resolves the app's same-origin `/api/...` requests.
 */
export const defaultHandlers = [
  http.get('/api/health', () => HttpResponse.json(healthy)),
  http.get('/api/queue', () => HttpResponse.json(idleQueue)),
  http.get('/api/games/latest', () => HttpResponse.json({ game: null })),
  http.get('/api/experiments', () => HttpResponse.json(experiments)),
  http.get('/api/experiments/:id', ({ params }) => {
    const found = experiments.find((experiment) => experiment.id === params.id)
    return found
      ? HttpResponse.json(found)
      : problem(404, 'no_such_experiment', 'No Experiment has this id.')
  }),
  http.get('/api/experiments/:id/games', ({ params }) =>
    HttpResponse.json(params.id === baseline.id ? baselineGames : []),
  ),
  http.get('/api/experiments/:id/results', ({ params }) =>
    HttpResponse.json(
      params.id === baseline.id
        ? baselineResults
        : { leaderboard: [], head_to_head: [], games_awaiting_evaluation: 0 },
    ),
  ),
  http.get('/api/experiments/:id/cost', ({ params }) =>
    params.id === baseline.id
      ? HttpResponse.json(baselineCost)
      : problem(404, 'no_such_experiment', 'No Experiment has this id.'),
  ),
  http.get('/api/spending', () => HttpResponse.json(spending)),
  http.post('/api/experiments/estimate', () => HttpResponse.json(estimate)),
  http.post('/api/experiments/:id/game-pairs/estimate', () => HttpResponse.json(estimate)),
  http.get('/api/harness-versions', () => HttpResponse.json([v1, v2])),
  http.get('/api/harness-versions/starting-values', () => HttpResponse.json(startingValues)),
  http.get('/api/models', () => HttpResponse.json(lineup)),
  http.get('/api/tool-sets', () => HttpResponse.json(toolSets)),
  http.get('/api/tools', () => HttpResponse.json(tools)),
]

/** The mocked network of every test (`setup.ts` starts it). A request no handler answers fails. */
export const server = setupServer(...defaultHandlers)

/**
 * Records every request the app sends from now until the test ends, as `METHOD /path` (the query
 * string dropped), in the order they were sent.
 */
export function recordRequests(): string[] {
  const requests: string[] = []
  const record = ({ request }: { request: Request }) => {
    requests.push(`${request.method} ${new URL(request.url).pathname}`)
  }
  server.events.on('request:start', record)
  onTestFinished(() => {
    server.events.removeListener('request:start', record)
  })
  return requests
}
