import { http, HttpResponse } from 'msw/http'
import { setupServer } from 'msw/node'
import { onTestFinished } from 'vitest'
import { experiments } from './fixtures/experiments.ts'
import { v1, v2 } from './fixtures/harnessVersions.ts'
import { healthy } from './fixtures/health.ts'
import { lineup } from './fixtures/models.ts'
import { idleQueue } from './fixtures/queue.ts'

/**
 * The API every test starts from: healthy, with an idle queue, the recorded Game's Experiment, two
 * Harness versions and a Model lineup. A test overrides only what differs with `server.use(...)`;
 * `setup.ts` resets the overrides after each test. Paths are relative: MSW resolves them against jsdom's
 * `location`, as the browser resolves the app's same-origin `/api/...` requests.
 */
export const defaultHandlers = [
  http.get('/api/health', () => HttpResponse.json(healthy)),
  http.get('/api/queue', () => HttpResponse.json(idleQueue)),
  http.get('/api/experiments', () => HttpResponse.json(experiments)),
  http.get('/api/harness-versions', () => HttpResponse.json([v1, v2])),
  http.get('/api/models', () => HttpResponse.json(lineup)),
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
