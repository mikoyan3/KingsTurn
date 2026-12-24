import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import type { GameResponse as Game, QueueStatusResponse } from '@/shared/api/contract.ts'
import { baseline } from '@/test/fixtures/experiments.ts'
import { BLACK, EXPERIMENT_ID, recordedGame, recordedTurn } from '@/test/fixtures/game.ts'
import { idleQueue } from '@/test/fixtures/queue.ts'
import { server } from '@/test/server.ts'

// Home in Final mix's look (#256, research design §33.3, §33.4, §33.14; rows H of docs/reviews/2026-12-13-final-mix-diff.md).

beforeAll(() => import('@/features/games'))

/** The recorded Game's Agents as Lineup Models: GPT-4.1 mini (White) and Llama 3.3 (Black). */
const GPT = {
  ...recordedGame.white_agent,
  name: 'gpt-4.1-mini · native-bare-v1',
  model: 'gpt-4.1-mini',
  model_display_name: 'GPT-4.1 mini',
  model_short_name: 'GPT',
}
const LLAMA = {
  ...recordedGame.black_agent,
  name: 'Llama-3.3-70B-Instruct · native-bare-v2',
  model: 'Llama-3.3-70B-Instruct',
  model_display_name: 'Llama 3.3',
  model_short_name: 'Llama',
}
const named: Game = { ...recordedGame, white_agent: GPT, black_agent: LLAMA }

function runningAfter(turns: number, game: Game = named): Game {
  return {
    ...game,
    status: 'running',
    result: null,
    termination: null,
    forfeit_reason: null,
    pgn: null,
    finished_at: null,
    cost_usd: null,
    turns: game.turns.slice(0, turns),
  }
}

const runningQueue: QueueStatusResponse = {
  ...idleQueue,
  running: { id: recordedGame.id, white_agent: GPT.name, black_agent: LLAMA.name },
}

function openHome() {
  window.history.pushState({}, '', '/')
  render(<App queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} />)
}

const serveRunning = (game: Game) =>
  server.use(
    http.get('/api/queue', () => HttpResponse.json(runningQueue)),
    http.get(`/api/games/${game.id}`, () => HttpResponse.json(game)),
  )
const serveLatest = (game: Game) =>
  server.use(
    http.get('/api/games/latest', () => HttpResponse.json({ game })),
    http.get(`/api/games/${game.id}`, () => HttpResponse.json(game)),
  )

const currentGame = () => screen.findByRole('region', { name: 'Current game' })

describe('Home in Final mix: the result', () => {
  it('stands on the background, not in a panel', async () => {
    serveRunning(runningAfter(1))
    openHome()

    expect(await currentGame()).not.toHaveClass('glass-panel')
  })

  it('says who is thinking in a 30px h1, by the Model’s name, under a pulsing "Live now"', async () => {
    serveRunning(runningAfter(1))
    openHome()

    const game = await currentGame()
    const headline = await within(game).findByRole('heading', {
      level: 1,
      name: 'Llama 3.3 is thinking',
    })
    expect(headline).toHaveClass('text-3xl')
    const live = within(game).getByText('Live now')
    expect(live).toHaveClass('live-now')
  })

  it('quotes the words of the last Move under the headline', async () => {
    const first = recordedTurn(0)
    serveRunning({
      ...runningAfter(1),
      turns: [
        {
          ...first,
          model_calls: first.model_calls.map((call, i) =>
            i === 1 ? { ...call, reply_text: 'I take the centre.' } : call,
          ),
        },
      ],
    })
    openHome()

    const game = await currentGame()
    expect(
      await within(game).findByText('GPT-4.1 mini on 1. e4: “I take the centre.”'),
    ).toBeInTheDocument()
  })

  it('offers "Watch the game" as the main button and "See the match" beside it', async () => {
    serveRunning(runningAfter(1))
    openHome()

    const game = await currentGame()
    const watch = await within(game).findByRole('link', { name: 'Watch the game' })
    expect(watch).toHaveAttribute('href', `/games/${recordedGame.id}`)
    expect(watch).toHaveClass('glass-primary')
    expect(within(game).getByRole('link', { name: 'See the match' })).toHaveAttribute(
      'href',
      `/experiments/${EXPERIMENT_ID}`,
    )
  })

  it('shows the board in the larger frame at Final mix’s size', async () => {
    serveRunning(runningAfter(1))
    openHome()

    const board = await within(await currentGame()).findByRole('figure', { name: 'Board' })
    expect(board).toHaveClass('board-slab')
    expect(board.parentElement).toHaveClass('w-[min(46vh,430px)]')
  })

  it('names the winner and how the game ended once it is over', async () => {
    serveLatest({
      ...named,
      result: '0-1',
      termination: 'checkmate',
      forfeit_reason: null,
    })
    openHome()

    const game = await currentGame()
    expect(
      await within(game).findByRole('heading', { level: 1, name: 'Llama 3.3 won by checkmate' }),
    ).toBeInTheDocument()
    expect(within(game).getByText(/^Latest result/)).toBeInTheDocument()
    expect(within(game).queryByText('Live now')).not.toBeInTheDocument()
  })

  it('keeps an h1 when the game cannot be shown at all', async () => {
    vi.resetModules()
    vi.doMock('@/features/games', async (importOriginal) => ({
      ...(await importOriginal<object>()),
      GamePreview: () => {
        throw new Error('broken')
      },
    }))
    onTestFinished(() => {
      vi.doUnmock('@/features/games')
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { App: FreshApp } = await import('@/app/App.tsx')
    serveRunning(runningAfter(1))
    window.history.pushState({}, '', '/')
    render(
      <FreshApp queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} />,
    )

    const game = await currentGame()
    expect(await within(game).findByRole('alert')).toHaveTextContent('Could not load the game.')
    expect(within(game).getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument()
  }, 30_000)

  it('says White and Black when both sides play the same Model', async () => {
    serveRunning(runningAfter(1, { ...named, black_agent: { ...GPT, id: BLACK.id } }))
    openHome()

    expect(
      await within(await currentGame()).findByRole('heading', {
        level: 1,
        name: 'Black is thinking',
      }),
    ).toBeInTheDocument()
  })
})

describe('Home in Final mix: your experiments', () => {
  const lineup = {
    ...baseline,
    agents: baseline.agents.map((agent, i) => ({
      ...agent,
      ...(i === 0 ? GPT : LLAMA),
      id: agent.id,
    })),
  }
  const card = async (name: string) => {
    const section = await screen.findByRole('region', { name: 'Your experiments' })
    const link = await within(section).findByRole('link', { name })
    const item = link.closest('li')
    if (item === null) throw new Error(`No card for ${name}`)
    return item
  }

  it('has a plain "New experiment" button beside the heading', async () => {
    openHome()

    const section = await screen.findByRole('region', { name: 'Your experiments' })
    expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent('Your experiments')
    const button = within(section).getByRole('link', { name: 'New experiment' })
    expect(button).toHaveAttribute('href', '/experiments/new')
    expect(button).toHaveClass('glass-secondary')
    expect(button).not.toHaveClass('glass-primary')
  })

  it('shows a badge per Model, the match score at the right, the name and one line of progress', async () => {
    server.use(http.get('/api/experiments', () => HttpResponse.json([lineup])))
    openHome()

    const item = await card('Baseline')
    const shown = within(item)
    const badges = shown.getByRole('list', { name: 'Agents' })
    expect(
      within(badges)
        .getAllByRole('listitem')
        .map((badge) => badge.textContent),
    ).toEqual(['GGPT-4.1 mini · native-bare-v1', 'LLlama 3.3 · native-bare-v2'])
    const [gpt, llama] = within(badges).getAllByRole('listitem')
    // jsdom keeps a `var()` colour only in the style attribute.
    expect(gpt?.firstElementChild?.getAttribute('style')).toContain('var(--model-gpt-fill)')
    expect(llama?.firstElementChild?.getAttribute('style')).toContain('var(--model-llama-fill)')
    // GPT won 1 and lost 2 (results.ts).
    expect(await shown.findByText('1 : 2')).toHaveClass('font-scoreboard')
    expect(shown.getByRole('heading', { level: 3, name: 'Baseline' })).toBeInTheDocument()
    expect(shown.getByText('A game is live. 3 of 6 games played, 1 aborted')).toBeInTheDocument()
    expect(item).toHaveClass('panel-hover')
  })

  it('says what state an experiment without a live game is in', async () => {
    server.use(
      http.get('/api/experiments', () =>
        HttpResponse.json([
          {
            ...lineup,
            games: { queued: 0, running: 0, finished: 4, aborted: 0 },
            status: 'idle',
          },
        ]),
      ),
    )
    openHome()

    expect(within(await card('Baseline')).getByText('Idle. 4 games played')).toBeInTheDocument()
  })
})
