import { QueryClient } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { App } from '@/app/App.tsx'
import type { GameResponse as Game } from '@/shared/api/contract.ts'
import type { EvaluationSet } from '@/test/fixtures/evaluation.ts'
import { recordedGame } from '@/test/fixtures/game.ts'
import { server } from '@/test/server.ts'

/**
 * Serves `game` as `GET /api/games/{id}` and `evaluations` (none by default) as its Evaluations.
 * The rest of the API is the default one (`@/test/server.ts`): healthy, with an idle queue and the
 * recorded Game's Experiment.
 */
export function serveGame(game: Game = recordedGame, evaluations: EvaluationSet[] = []): void {
  server.use(
    http.get(`/api/games/${game.id}`, () => HttpResponse.json(game)),
    http.get(`/api/games/${game.id}/evaluations`, () => HttpResponse.json(evaluations)),
  )
}

/** Renders the app at a Game's page; returns its query client, to read a query's state. */
export function openGame(gameId: string = recordedGame.id): QueryClient {
  window.history.pushState({}, '', `/games/${gameId}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
  return queryClient
}

/** Opens the drawer that holds the move list, the Referee's details, the Turn trace and the PGN. */
export async function openDetails(user: UserEvent = userEvent.setup()): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Moves and details' }))
}
