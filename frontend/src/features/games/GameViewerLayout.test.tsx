import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import type { GameResponse as Game } from '@/shared/api/contract.ts'
import { GAME_POLL_INTERVAL_MS } from './api/games.ts'
import {
  latestEvaluationSet,
  olderEvaluationSet,
  type EvaluationSet,
} from '@/test/fixtures/evaluation.ts'
import { baseline } from '@/test/fixtures/experiments.ts'
import { AFTER_E5, BLACK, START_FEN, WHITE, recordedGame } from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'

// The composition of the Game viewer (#212): the scoreboard, the two Agents face to face, the strip
// of Turns and the drawer.

// Load the Game viewer and the verdict's chart up front (#270): the chart sits behind its own
// `lazy()`, so preloading the feature alone left the first test that draws it transforming
// Recharts inside its `findBy…` budget, which a busy full run overran.
beforeAll(() =>
  Promise.all([import('@/features/games'), import('./components/WinningChancesGraph.tsx')]),
)

const RESULTS_PATH = `/api/experiments/${baseline.id}/results`

/** Serves the Game as `snapshots` in turn, then the last, with `evaluations`. */
function serveGame(snapshots: Game[], evaluations: EvaluationSet[] = []) {
  let served = 0
  server.use(
    http.get(`/api/games/${recordedGame.id}`, () => {
      const snapshot = nth(snapshots, Math.min(served, snapshots.length - 1))
      served += 1
      return HttpResponse.json(snapshot)
    }),
    http.get(`/api/games/${recordedGame.id}/evaluations`, () => HttpResponse.json(evaluations)),
  )
}

async function openGame() {
  window.history.pushState({}, '', `/games/${recordedGame.id}`)
  render(<App queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} />)
  return screen.findByRole('region', { name: 'Scoreboard' })
}

/** The recorded Game while it could still change, after its first `turns` Turns. */
function live(status: 'queued' | 'running', turns: number): Game {
  return {
    ...recordedGame,
    status,
    result: null,
    termination: null,
    forfeit_reason: null,
    pgn: null,
    finished_at: null,
    cost_usd: null,
    turns: recordedGame.turns.slice(0, turns),
  }
}

/** The results with WHITE's record against BLACK as given, and BLACK's as its mirror. */
function headToHead(wins: number, draws: number, losses: number) {
  return {
    ...baselineResults,
    head_to_head: [
      { agent_id: BLACK.id, opponent_id: WHITE.id, wins: losses, draws, losses: wins },
      { agent_id: WHITE.id, opponent_id: BLACK.id, wins, draws, losses },
    ],
  }
}

const panel = (name: string) => screen.getByRole('region', { name })
/** A finished Game opens with the verdict; the strip of Turns is one click away. */
async function openStrip(user = userEvent.setup()) {
  await openGame()
  await user.click(screen.getByRole('button', { name: 'Show every turn' }))
}
const strip = () => screen.getByRole('list', { name: 'Turns' })

describe('Game viewer scoreboard', () => {
  it('names both Agents with their setups and says who plays White', async () => {
    serveGame([recordedGame])

    const scoreboard = await openGame()

    const white = within(scoreboard).getByRole('group', { name: 'GPT baseline' })
    const black = within(scoreboard).getByRole('group', { name: 'Claude baseline' })
    expect(white).toHaveTextContent('gpt-test')
    expect(white).toHaveTextContent('White, ')
    expect(black).toHaveTextContent('claude-test')
    expect(black).toHaveTextContent('Black, ')
    // The setup is the Agent's Harness version, which arrives with the Experiments.
    expect(await within(white).findByText(/baseline v1/)).toBeInTheDocument()
    expect(within(black).getByText(/baseline v1/)).toBeInTheDocument()
  })

  it('names a Lineup Model by its display name and its Agent by display name and setup', async () => {
    const gpt = {
      model: 'gpt-4.1-mini',
      model_display_name: 'GPT-4.1 mini',
      model_short_name: 'GPT',
    }
    serveGame([
      {
        ...recordedGame,
        white_agent: { ...recordedGame.white_agent, ...gpt, name: 'gpt-4.1-mini · baseline v1' },
      },
    ])

    const scoreboard = await openGame()

    const white = within(scoreboard).getByRole('group', { name: 'GPT-4.1 mini · baseline v1' })
    expect(white).toHaveTextContent('GPT-4.1 mini')
    expect(white).not.toHaveTextContent('gpt-4.1-mini')
  })

  it('tells two Agents of the same Model apart by the name of their setup', async () => {
    const [first, second] = [nth(baseline.agents, 0), nth(baseline.agents, 1)]
    const model = 'gpt-4.1-mini'
    server.use(
      http.get('/api/experiments', () =>
        HttpResponse.json([
          {
            ...baseline,
            agents: [
              { ...first, model },
              {
                ...second,
                model,
                harness_version: { ...second.harness_version, name: 'notes v2' },
              },
            ],
          },
        ]),
      ),
    )
    serveGame([
      {
        ...recordedGame,
        white_agent: { ...recordedGame.white_agent, model },
        black_agent: { ...recordedGame.black_agent, model },
      },
    ])

    const scoreboard = await openGame()

    expect(await within(scoreboard).findByText(/baseline v1/)).toBeInTheDocument()
    expect(within(scoreboard).getByText(/notes v2/)).toBeInTheDocument()
  })

  it('shows the match score of the two Agents in this Experiment, draws as halves', async () => {
    server.use(http.get(RESULTS_PATH, () => HttpResponse.json(headToHead(2, 1, 0))))
    serveGame([recordedGame])

    const scoreboard = await openGame()

    expect(await within(scoreboard).findByText('2½ : ½')).toBeInTheDocument()
    expect(scoreboard).toHaveTextContent('Match score')
  })

  it('shows 0 : 0 before the two Agents have finished a Game', async () => {
    server.use(
      http.get(RESULTS_PATH, () => HttpResponse.json({ ...baselineResults, head_to_head: [] })),
    )
    serveGame([live('running', 1)])

    const scoreboard = await openGame()

    expect(await within(scoreboard).findByText('0 : 0')).toBeInTheDocument()
  })

  it('shows no match score when one Agent plays itself', async () => {
    serveGame([{ ...recordedGame, black_agent: recordedGame.white_agent }])

    const scoreboard = await openGame()

    expect(within(scoreboard).getByText('One agent plays both sides')).toBeInTheDocument()
    expect(scoreboard).not.toHaveTextContent('Match score')
  })

  it('says so when the match score could not be loaded', async () => {
    server.use(http.get(RESULTS_PATH, () => problem(500, 'internal_error', 'Unexpected error')))
    serveGame([recordedGame])

    const scoreboard = await openGame()

    expect(
      await within(scoreboard).findByText('Match score could not be loaded'),
    ).toBeInTheDocument()
  })

  it('counts the Game being watched once it ends, and reads no score in between', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    let reads = 0
    server.use(
      http.get(RESULTS_PATH, () => {
        reads += 1
        return HttpResponse.json(reads === 1 ? headToHead(1, 0, 2) : headToHead(2, 0, 2))
      }),
    )
    serveGame([live('running', 3), live('running', 3), recordedGame])
    const scoreboard = await openGame()
    expect(await within(scoreboard).findByText('1 : 2')).toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(GAME_POLL_INTERVAL_MS))
    expect(reads).toBe(1)
    await act(() => vi.advanceTimersByTimeAsync(GAME_POLL_INTERVAL_MS))

    expect(await within(scoreboard).findByText('2 : 2')).toBeInTheDocument()
    expect(reads).toBe(2)
  })

  it.each<[string, Game, string]>([
    ['queued', live('queued', 0), 'Waiting for the game to start…'],
    ['running', live('running', 2), 'Game in progress'],
    [
      'finished',
      { ...recordedGame, termination: 'checkmate', forfeit_reason: null, result: '0-1' },
      'Black won 0-1 · Checkmate',
    ],
    [
      'drawn',
      { ...recordedGame, termination: 'stalemate', forfeit_reason: null, result: '1/2-1/2' },
      'Draw 1/2-1/2 · Stalemate',
    ],
    ['forfeited', recordedGame, 'White won 1-0 · Forfeit: illegal move limit'],
    [
      'aborted',
      { ...recordedGame, status: 'aborted', result: null, termination: null, forfeit_reason: null },
      'Aborted (no result)',
    ],
  ])('says in words how a %s Game stands', async (_, game, words) => {
    serveGame([game])

    const scoreboard = await openGame()

    expect(within(scoreboard).getByRole('status')).toHaveTextContent(words)
  })
})

describe('Game viewer Agent panels', () => {
  it('keeps each Agent’s last Turn on its own side', async () => {
    serveGame([recordedGame])
    const user = userEvent.setup()
    await openStrip(user)
    await user.click(within(strip()).getByRole('button', { name: /^2\. Nf3/ }))

    expect(panel('GPT baseline (White)')).toHaveTextContent('Played Nf3')
    expect(panel('Claude baseline (Black)')).toHaveTextContent('Played e5')
  })

  it('shows the thinking Agent on its side while the other keeps its last Turn', async () => {
    serveGame([live('running', 2)])
    await openGame()

    expect(
      within(panel('GPT baseline (White)')).getByRole('status', {
        name: 'Move 2, thinking',
      }),
    ).toBeInTheDocument()
    const other = panel('Claude baseline (Black)')
    expect(within(other).queryByRole('status')).not.toBeInTheDocument()
    expect(other).toHaveTextContent('Played e5')
  })

  it('says that neither Agent has played in a queued Game', async () => {
    serveGame([live('queued', 0)])
    await openGame()

    expect(panel('GPT baseline (White)')).toHaveTextContent('Waiting for its first turn')
    expect(panel('Claude baseline (Black)')).toHaveTextContent('Waiting for its first turn')
    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent(`FEN: ${START_FEN}`)
    expect(screen.getByText('No turn has been played yet.')).toBeInTheDocument()
  })

  it("shows the board in Final mix's frame", async () => {
    serveGame([live('queued', 0)])
    await openGame()

    expect(screen.getByRole('figure', { name: 'Board' })).toHaveClass('board-frame')
  })
})

describe('Game viewer strip of Turns', () => {
  it('has one column per Turn, naming its steps before the Move and its illegal tries', async () => {
    serveGame([recordedGame])
    await openStrip()

    expect(
      within(strip())
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual([
      '1. e4: 1 step, 1 illegal try',
      '1… e5: 1 step, 1 illegal try',
      '2. Nf3: 0 steps',
      '2… Forfeit: 2 steps, 2 illegal tries',
    ])
  })

  it('marks the current Turn and goes to a chosen one', async () => {
    serveGame([recordedGame])
    const user = userEvent.setup()
    await openStrip(user)
    const column = (name: RegExp) => within(strip()).getByRole('button', { name })
    expect(column(/^2… Forfeit/)).toHaveAttribute('aria-current', 'true')

    await user.click(column(/^1… e5/))

    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent(`FEN: ${AFTER_E5}`)
    expect(column(/^1… e5/)).toHaveAttribute('aria-current', 'true')
    expect(column(/^2… Forfeit/)).not.toHaveAttribute('aria-current')
  })

  it('is one Tab stop, and ← / → take the focus along', async () => {
    serveGame([recordedGame])
    const user = userEvent.setup()
    await openStrip(user)
    const column = (name: RegExp) => within(strip()).getByRole('button', { name })
    // Back from the button that opened the strip, past the caption's "illegal try".
    await user.tab({ shift: true })
    await user.tab({ shift: true })
    expect(column(/^2… Forfeit/)).toHaveFocus()

    await user.keyboard('{ArrowLeft}')

    expect(column(/^2\. Nf3/)).toHaveFocus()
    await user.tab()
    expect(strip().contains(document.activeElement)).toBe(false)
  })
})

describe('Game viewer drawer', () => {
  it('holds the moves, the Referee’s details, the Turn trace and the PGN, closed at first', async () => {
    serveGame([recordedGame], [olderEvaluationSet, latestEvaluationSet])
    const user = userEvent.setup()
    await openGame()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Moves and details' }))

    const drawer = within(screen.getByRole('dialog', { name: 'Moves and details' }))
    expect(drawer.getByRole('list', { name: 'Moves' })).toBeInTheDocument()
    expect(await drawer.findByRole('combobox', { name: 'Evaluation set' })).toBeInTheDocument()
    expect(drawer.getByRole('switch', { name: 'Show the best move' })).not.toBeChecked()
    expect(drawer.getByRole('button', { name: 'Game summary' })).toBeInTheDocument()
    expect(drawer.getByRole('button', { name: /^Technical details/ })).toBeInTheDocument()
    expect(drawer.getByRole('link', { name: 'Download PGN' })).toBeInTheDocument()
  })

  it('stays open while the reader steps through the Game, and closes with Escape', async () => {
    serveGame([recordedGame])
    const user = userEvent.setup()
    await openGame()
    const opener = screen.getByRole('button', { name: 'Moves and details' })
    await user.click(opener)

    await user.keyboard('{ArrowLeft}')
    await user.click(screen.getByRole('button', { name: 'Previous move' }))

    const drawer = screen.getByRole('dialog', { name: 'Moves and details' })
    expect(within(drawer).getByRole('button', { name: '1… e5' })).toHaveAttribute(
      'aria-current',
      'true',
    )

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })
})
