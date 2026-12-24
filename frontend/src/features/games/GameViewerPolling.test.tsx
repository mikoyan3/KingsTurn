import { defaultScheduler, notifyManager } from '@tanstack/react-query'
import { act, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { GameResponse as Game } from '@/shared/api/contract.ts'
import { recordedGame, toolCall } from '@/test/fixtures/game.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'
import { GAME_POLL_INTERVAL_MS } from './api/games.ts'
import { openDetails, openGame, serveGame } from './viewerTesting.tsx'

// How the Game viewer follows a Game while it can still change, and when it stops asking.

// Load the Game viewer and the verdict's chart up front (#270): the chart sits behind its own
// `lazy()`, so preloading the feature alone left the first test that draws it transforming
// Recharts inside its `findBy…` budget, which a busy full run overran.
beforeAll(() =>
  Promise.all([import('@/features/games'), import('./components/WinningChancesGraph.tsx')]),
)

describe('Game viewer polling', () => {
  /**
   * Only the polling interval runs on fake time; promises, React and TanStack's notifications keep
   * real timers, so the screen is awaited with `findBy…` after each poll.
   */
  function fakePollingClock() {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
  }

  /** Lets `polls` polling intervals pass. */
  async function poll(polls = 1) {
    await act(() => vi.advanceTimersByTimeAsync(GAME_POLL_INTERVAL_MS * polls))
  }

  /** The recorded Game as it looked while running, after its first `turns` Turns. */
  function runningAfter(turns: number): Game {
    return {
      ...recordedGame,
      status: 'running',
      result: null,
      termination: null,
      forfeit_reason: null,
      pgn: null,
      finished_at: null,
      cost_usd: null,
      turns: recordedGame.turns.slice(0, turns),
    }
  }

  /**
   * Serves `GET /api/games/{id}` as `snapshots` in turn, then the last; a number is an HTTP error
   * status instead of a Game. The Game has no Evaluations. Returns how many times it was asked.
   */
  function serveSnapshots(...snapshots: (Game | number)[]) {
    let served = 0
    server.use(
      http.get(`/api/games/${recordedGame.id}`, () => {
        const snapshot = nth(snapshots, Math.min(served, snapshots.length - 1))
        served += 1
        return typeof snapshot === 'number'
          ? new HttpResponse(null, { status: snapshot })
          : HttpResponse.json(snapshot)
      }),
      http.get(`/api/games/${recordedGame.id}/evaluations`, () => HttpResponse.json([])),
    )
    return () => served
  }

  it('re-fetches a running Game every poll interval, following its newest move', async () => {
    fakePollingClock()
    const gameRequests = serveSnapshots(runningAfter(2), runningAfter(3))
    openGame()
    await openDetails()
    const main = screen.getByRole('main')

    expect(
      await within(main).findByRole('status', { name: 'Move 2, thinking' }),
    ).toBeInTheDocument()
    expect(gameRequests()).toBe(1)

    await poll()

    // The new Turn is known at once; the playback shows it at its own pace (GameViewerPlayback).
    expect(await screen.findByRole('button', { name: '2. Nf3' })).toBeInTheDocument()
    expect(gameRequests()).toBe(2)
  })

  it('stops polling a running Game once it ends', async () => {
    fakePollingClock()
    const gameRequests = serveSnapshots(runningAfter(3), recordedGame)
    openGame()
    await openDetails()
    await within(await screen.findByRole('region', { name: 'Claude baseline (Black)' })).findByRole(
      'status',
      { name: 'Move 2, thinking' },
    )

    await poll()

    expect(await screen.findByRole('button', { name: '2… Forfeit' })).toBeInTheDocument()
    expect(gameRequests()).toBe(2)

    await poll(4)

    expect(gameRequests()).toBe(2)
  })

  it('lists the tool calls of the Turn in progress under the thinking indicator', async () => {
    serveGame({
      ...runningAfter(2),
      turn_in_progress: {
        ply: 3,
        color: 'white',
        agent_id: recordedGame.white_agent.id,
        model_call_count: 2,
        tool_calls: [
          toolCall({ sequence: 1, name: 'list_legal_moves', result: 'Nf3 Nc3 d4' }),
          toolCall({
            sequence: 2,
            name: 'submit_move',
            arguments: '{"move": "Ke3"}',
            result: 'Illegal move.',
            validity: 'illegal_move',
            illegal_move_kind: 'piece_cannot_move_there',
          }),
        ],
      },
    })
    openGame()

    const indicator = await within(
      await screen.findByRole('region', { name: 'GPT baseline (White)' }),
    ).findByRole('status', { name: 'Move 2, thinking' })
    const calls = within(indicator).getByRole('list', { name: 'Steps' })
    expect(
      within(calls)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Used list_legal_movesNf3 Nc3 d4', 'Tried Ke3Illegal move.'])
  })

  it('does not poll a Game that has already ended', async () => {
    fakePollingClock()
    const gameRequests = serveSnapshots(recordedGame)
    openGame()
    await openDetails()
    await screen.findByRole('button', { name: '2… Forfeit' })

    await poll(4)

    expect(gameRequests()).toBe(1)
    expect(screen.queryByText(/, thinking$/)).not.toBeInTheDocument()
  })

  it('keeps showing the Game when one poll fails, and polls on', async () => {
    fakePollingClock()
    // TanStack Query tells React about a change on a later macrotask by default. On a microtask,
    // the render that follows the failed poll happens inside the `act` that waits for it below.
    notifyManager.setScheduler(queueMicrotask)
    onTestFinished(() => notifyManager.setScheduler(defaultScheduler))
    serveSnapshots(runningAfter(2), 502, runningAfter(3))
    const queryClient = openGame()
    await openDetails()
    await screen.findByRole('button', { name: '1… e5' })

    await poll()
    await act(() =>
      vi.waitFor(() =>
        expect(queryClient.getQueryState(['games', recordedGame.id])).toMatchObject({
          status: 'error',
          fetchStatus: 'idle',
        }),
      ),
    )

    expect(screen.getByRole('button', { name: '1… e5' })).toBeInTheDocument()
    expect(screen.queryByText(/Could not load the game/)).not.toBeInTheDocument()

    await poll()

    expect(await screen.findByRole('button', { name: '2. Nf3' })).toBeInTheDocument()
  })

  it('stops polling a Game it could not load', async () => {
    fakePollingClock()
    const gameRequests = serveSnapshots(404)
    openGame()
    expect(await screen.findByText(/Could not load the game: .*404/)).toBeInTheDocument()

    await poll(4)

    expect(gameRequests()).toBe(1)
  })
})
