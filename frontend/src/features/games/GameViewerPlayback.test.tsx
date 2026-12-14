import { QueryClient } from '@tanstack/react-query'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import type { GameResponse as Game, TurnResponse as Turn } from '@/shared/api/contract.ts'
import { GAME_POLL_INTERVAL_MS } from './api/games.ts'
import { PHASE_MS } from './playback.ts'
import {
  AFTER_E4,
  AFTER_E5,
  AFTER_NF3,
  START_FEN,
  recordedGame,
  recordedTurn,
} from '@/test/fixtures/game.ts'
import { setPrefersReducedMotion } from '@/test/matchMedia.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'

// Paced playback (#209). Every timer here is fake: the viewer's phases run on `setTimeout` and the
// polling on `setInterval`, so time only passes when a test says so.

beforeAll(() => import('@/features/games'))

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
  })
  onTestFinished(() => {
    vi.useRealTimers()
  })
})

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

/** Serves `GET /api/games/{id}` as `snapshots` in turn, then the last; the Game has no Evaluations. */
function serveSnapshots(...snapshots: Game[]) {
  let served = 0
  server.use(
    http.get(`/api/games/${recordedGame.id}`, () => {
      const snapshot = nth(snapshots, Math.min(served, snapshots.length - 1))
      served += 1
      return HttpResponse.json(snapshot)
    }),
    http.get(`/api/games/${recordedGame.id}/evaluations`, () => HttpResponse.json([])),
  )
}

/** Opens the Game and waits, a fake millisecond at a time, until its board is on screen. */
async function openGame() {
  window.history.pushState({}, '', `/games/${recordedGame.id}`)
  render(<App queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} />)
  await vi.waitFor(() => screen.getByRole('figure', { name: 'Board' }), {
    interval: 1,
    timeout: 5000,
  })
}

async function elapse(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms))
}

/** Lets one poll pass and waits until the Game it served has `turns` Turns. */
async function pollUntil(turns: number) {
  await elapse(GAME_POLL_INTERVAL_MS)
  await vi.waitFor(
    () => {
      expect(
        within(screen.getByRole('list', { name: 'Turns' })).getAllByRole('button'),
      ).toHaveLength(turns)
    },
    { interval: 1, timeout: 5000 },
  )
}

/** The position the board shows, read from its caption. */
function boardFen(): string {
  const caption = screen.getByRole('figure', { name: 'Board' }).textContent
  return /FEN: (\S+ \S+ \S+ \S+ \S+ \S+)/.exec(caption)?.[1] ?? ''
}

/** The Agent panel ("GPT baseline (White)") whose Agent is thinking, or `null` when none is. */
function thinking(): string | null {
  const status = screen
    .queryAllByRole('status')
    .find((candidate) => /^Move \d+, (thinking|thought for)/.test(candidate.textContent))
  return status?.closest('section[aria-label]')?.getAttribute('aria-label') ?? null
}

/** The thinking status in the panel named `panel`. */
const thinkingIn = (panel: string) =>
  within(screen.getByRole('region', { name: panel })).getByRole('status')

/**
 * Lets up to `ms` pass, one due timer at a time, and returns every position the board showed, in
 * order, and the fake time at which each Agent's thinking status first appeared after the previous
 * one. It stops early once no timer is left, or once `until` holds after a step.
 *
 * Jumping from timer to timer, not in fixed slices, keeps a test's cost proportional to the phases
 * it plays rather than to the fake time it watches (#234): 50 ms slices made one test take ~1,800
 * renders, time out under load, and keep running into the tests after it.
 */
async function watch(ms: number, until: () => boolean = () => false) {
  const positions = [boardFen()]
  let lastThinking = thinking()
  const thinkingStarts = lastThinking === null ? [] : [{ who: lastThinking, at: 0 }]
  const start = Date.now()
  let done = false
  while (!done && vi.getTimerCount() > 0 && Date.now() - start < ms) {
    await act(() => vi.advanceTimersToNextTimerAsync())
    const at = Date.now() - start
    const fen = boardFen()
    if (positions.at(-1) !== fen) positions.push(fen)
    const now = thinking()
    if (now !== null && now !== lastThinking) thinkingStarts.push({ who: now, at })
    lastThinking = now
    done = until()
  }
  return { positions, thinkingStarts }
}

/** Whether playback is paused or over: the Play button is back. */
const stopped = () => screen.queryByRole('button', { name: 'Play' }) !== null

describe('Game viewer playback', () => {
  it('plays Moves that arrive in the same poll one at a time, in order', async () => {
    serveSnapshots(runningAfter(1), runningAfter(3))
    await openGame()
    expect(boardFen()).toBe(AFTER_E4)

    await pollUntil(3)
    const { positions } = await watch(15_000)

    expect(positions).toEqual([AFTER_E4, AFTER_E5, AFTER_NF3])
  })

  it('takes at least 2 seconds for a Turn at 1×', async () => {
    serveSnapshots(runningAfter(1), runningAfter(3))
    await openGame()

    await pollUntil(3)
    const { thinkingStarts } = await watch(15_000)

    // Black's replayed Turn starts at once; White's starts when Black's has been shown.
    const [black, white] = thinkingStarts
    expect(black?.who).toBe('Claude baseline (Black)')
    expect(white?.who).toBe('GPT baseline (White)')
    expect((white?.at ?? 0) - (black?.at ?? 0)).toBeGreaterThanOrEqual(2000)
  })

  it('shortens a Turn at 2× and 4×', async () => {
    serveSnapshots(recordedGame)
    await openGame()
    const speed = () => screen.getByRole('button', { name: /^Speed/ })
    /** Replays the finished Game from the start and returns how long its first Turn took. */
    const firstTurnLength = async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play' }))
      const [white, black] = (await watch(30_000, stopped)).thinkingStarts
      expect(white?.who).toBe('GPT baseline (White)')
      expect(black?.who).toBe('Claude baseline (Black)')
      return (black?.at ?? 0) - (white?.at ?? 0)
    }

    expect(speed()).toHaveTextContent('1×')
    const atOne = await firstTurnLength()
    fireEvent.click(speed())
    expect(speed()).toHaveTextContent('2×')
    const atTwo = await firstTurnLength()
    fireEvent.click(speed())
    expect(speed()).toHaveTextContent('4×')
    const atFour = await firstTurnLength()

    expect(atTwo).toBeLessThan(atOne)
    expect(atFour).toBeLessThan(atTwo)
    // It replays the whole Game three times: ~13 s alone on a Windows laptop, too close to 15 s.
  }, 30_000)

  it('draws an Illegal move attempt in red during its step only', async () => {
    serveSnapshots(recordedGame)
    await openGame()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    const board = screen.getByRole('figure', { name: 'Board' })

    await elapse(1)
    expect(boardFen()).toBe(START_FEN)
    expect(board).not.toHaveTextContent('Illegal move attempts')

    await elapse(PHASE_MS.thinking)
    expect(board).toHaveTextContent('Illegal move attempts: e1 to e3.')
    expect(boardFen()).toBe(START_FEN)

    await elapse(PHASE_MS.illegalStep)
    expect(board).not.toHaveTextContent('Illegal move attempts')
  })

  it('lists the replayed Turn’s tool calls step by step under its thinking status', async () => {
    serveSnapshots(recordedGame)
    await openGame()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    await elapse(1)

    const status = thinkingIn('GPT baseline (White)')
    expect(within(status).queryByRole('listitem')).not.toBeInTheDocument()

    await elapse(PHASE_MS.thinking)
    expect(
      within(thinkingIn('GPT baseline (White)'))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Tried Ke3The king cannot move there.'])
  })

  it('shows what the Model said, above its steps, before the Move is played', async () => {
    const spoken: Turn = {
      ...recordedTurn(0),
      model_calls: recordedTurn(0).model_calls.map((call) => ({
        ...call,
        reasoning_text: call.sequence === 2 ? 'e4 takes the centre.' : null,
      })),
    }
    serveSnapshots({ ...recordedGame, turns: [spoken, ...recordedGame.turns.slice(1)] })
    await openGame()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    await elapse(1)
    const status = () => thinkingIn('GPT baseline (White)')

    // One phase per `elapse`: each phase's timer starts once the one before has rendered.
    await elapse(PHASE_MS.thinking)
    await elapse(PHASE_MS.illegalStep)
    expect(within(status()).queryByText('e4 takes the centre.')).not.toBeInTheDocument()

    await elapse(PHASE_MS.step)
    expect(
      within(status())
        .getAllByRole('heading')
        .map((h) => h.textContent),
    ).toEqual(['Reasoning'])
    expect(within(status()).getByText('e4 takes the centre.')).toBeInTheDocument()
    expect(boardFen()).toBe(START_FEN)

    await elapse(PHASE_MS.reason)
    expect(boardFen()).toBe(AFTER_E4)
  })

  it('pauses, showing the Turn complete, and resumes', async () => {
    serveSnapshots(runningAfter(1), runningAfter(3))
    await openGame()
    await pollUntil(3)
    await elapse(1)
    expect(thinking()).toBe('Claude baseline (Black)')

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))

    expect(boardFen()).toBe(AFTER_E5)
    expect(thinking()).toBeNull()
    expect((await watch(10_000)).positions).toEqual([AFTER_E5])

    fireEvent.click(screen.getByRole('button', { name: 'Play' }))

    expect((await watch(10_000)).positions).toEqual([AFTER_E5, AFTER_NF3])
  })

  it('pauses on the Turn before when stepping back with ← while a Turn plays', async () => {
    serveSnapshots(runningAfter(1), runningAfter(3))
    await openGame()
    await pollUntil(3)
    await elapse(PHASE_MS.thinking)

    fireEvent.keyDown(document.body, { key: 'ArrowLeft' })

    expect(boardFen()).toBe(AFTER_E4)
    expect(screen.getByRole('button', { name: /^1\. e4:/ })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
    expect((await watch(10_000)).positions).toEqual([AFTER_E4])
  })

  it('steps to the next Turn with the button, pausing there', async () => {
    serveSnapshots(runningAfter(1), runningAfter(3))
    await openGame()
    await pollUntil(3)
    await elapse(1)

    fireEvent.click(screen.getByRole('button', { name: 'Next move' }))

    expect(boardFen()).toBe(AFTER_E5)
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Previous move' }))

    expect(boardFen()).toBe(AFTER_E4)
  })

  it('pauses when a Turn is chosen from the strip', async () => {
    serveSnapshots(runningAfter(1), runningAfter(3))
    await openGame()
    await pollUntil(3)
    await elapse(1)

    fireEvent.click(screen.getByRole('button', { name: /^2\. Nf3:/ }))

    expect(boardFen()).toBe(AFTER_NF3)
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
  })

  it('says how many Turns it is behind, and jumps to live', async () => {
    serveSnapshots(runningAfter(1), runningAfter(3))
    await openGame()
    expect(screen.getByText('Live')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Jump to live' })).toBeDisabled()

    await pollUntil(3)
    await elapse(1)
    expect(screen.getByText('2 turns behind the real game')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Jump to live' }))

    expect(boardFen()).toBe(AFTER_NF3)
    expect(screen.getByText('Live')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    // Caught up, the viewer shows the Turn in progress.
    expect(thinking()).toBe('Claude baseline (Black)')
  })

  it('opens a finished Game at its end, paused, and replays it from the start', async () => {
    serveSnapshots(recordedGame)
    await openGame()
    expect(boardFen()).toBe(AFTER_NF3)
    fireEvent.click(screen.getByRole('button', { name: 'Show every turn' }))
    expect(screen.getByRole('button', { name: /^2… Forfeit:/ })).toHaveAttribute(
      'aria-current',
      'true',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    const { positions } = await watch(30_000, stopped)

    expect(positions).toEqual([START_FEN, AFTER_E4, AFTER_E5, AFTER_NF3])
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
  })

  it('keeps the strip while the last Turns of an ended Game play, then gives its place to the verdict', async () => {
    serveSnapshots(runningAfter(2), recordedGame)
    await openGame()
    await pollUntil(4)
    expect(thinking()).toBe('GPT baseline (White)')
    expect(screen.queryByText('The referee is reviewing the game')).not.toBeInTheDocument()

    await watch(30_000, stopped)

    expect(screen.getByText('The referee is reviewing the game')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Turns' })).not.toBeInTheDocument()
  })

  it('slides each Move into place when the system allows motion', async () => {
    // Every other test runs with reduced motion, so only this one plays a Move the animated way.
    setPrefersReducedMotion(false)
    serveSnapshots(recordedGame)
    await openGame()
    const board = screen.getByRole('figure', { name: 'Board' })
    /** The piece the board draws on `square` (`wP`), or `null`: its picture, not its caption. */
    const pieceOn = (square: string) =>
      board.querySelector(`[data-square="${square}"] [data-piece]`)?.getAttribute('data-piece') ??
      null

    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    const { positions } = await watch(30_000, stopped)

    expect(positions).toEqual([START_FEN, AFTER_E4, AFTER_E5, AFTER_NF3])
    expect([pieceOn('e4'), pieceOn('e5'), pieceOn('f3')]).toEqual(['wP', 'bP', 'wN'])
    expect([pieceOn('e2'), pieceOn('e7'), pieceOn('g1')]).toEqual([null, null, null])
  })

  it('shows the real thinking time of a Turn', async () => {
    serveSnapshots(recordedGame)
    await openGame()

    fireEvent.click(screen.getByRole('button', { name: 'Show every turn' }))
    fireEvent.click(screen.getByRole('button', { name: /^1\. e4:/ }))

    // Its two model calls took 900 ms and 1,100 ms.
    const white = within(screen.getByRole('region', { name: 'GPT baseline (White)' }))
    expect(white.getByText('Move 1, thought for 2.0 s')).toBeVisible()
  })

  it('ends a forfeited Turn in a bold last step instead of a Move', async () => {
    serveSnapshots(recordedGame)
    await openGame()

    const black = within(screen.getByRole('region', { name: 'Claude baseline (Black)' }))
    expect(black.getByText('Move 2, thought for 1.8 s')).toBeVisible()
    expect(black.getByText('Forfeited the game: illegal move limit').tagName).toBe('STRONG')
  })

  it('ends an aborted Turn in a bold last step instead of a Move', async () => {
    const aborted: Turn = { ...recordedTurn(0), outcome: 'aborted', move_uci: null, move_san: null }
    serveSnapshots({ ...recordedGame, status: 'aborted', result: null, turns: [aborted] })
    await openGame()

    expect(
      screen.getByText('Aborted by an infrastructure failure, so the game ended without a result'),
    ).toBeVisible()
  })
})
