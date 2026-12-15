import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import type { GameResponse as Game, QueueStatusResponse } from '@/shared/api/contract.ts'
import { baseline } from '@/test/fixtures/experiments.ts'
import { latestEvaluationSet, type EvaluationSet } from '@/test/fixtures/evaluation.ts'
import { recordedGame } from '@/test/fixtures/game.ts'
import { idleQueue } from '@/test/fixtures/queue.ts'
import { setPrefersReducedMotion } from '@/test/matchMedia.ts'
import { server } from '@/test/server.ts'

// Final mix's motion (#263, research design §33.16, §33.22; review rows T7–T11): the glows lean
// toward the thinking side, blocks fade in from below, lines draw themselves and the verdict's
// Accuracies count up, and none of it moves under reduced motion. The motion itself runs in CSS,
// which jsdom does not play, so these tests read what the screen asks for: the glows' lean and the
// classes that animate.

beforeAll(() =>
  Promise.all([
    import('@/features/games'),
    import('@/features/games/components/WinningChancesGraph.tsx'),
    import('@/features/experiments/components/MiniMatches.tsx'),
  ]),
)

function open(path: string) {
  window.history.pushState({}, '', path)
  render(<App queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} />)
}

/** The recorded Game while it is played, after its first `turns` Turns. */
function running(turns: number): Game {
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

function serveGame(game: Game, evaluations: EvaluationSet[] = []) {
  server.use(
    http.get(`/api/games/${game.id}`, () => HttpResponse.json(game)),
    http.get(`/api/games/${game.id}/evaluations`, () => HttpResponse.json(evaluations)),
  )
}

async function openGame(game: Game, evaluations: EvaluationSet[] = []) {
  serveGame(game, evaluations)
  open(`/games/${game.id}`)
  await screen.findByRole('region', { name: 'Scoreboard' })
}

/** `element`, which the test needs to exist and be an HTML element. */
function present(element: Element | null | undefined, what: string): HTMLElement {
  if (!(element instanceof HTMLElement)) throw new Error(`There is no ${what}`)
  return element
}

/** The two background glows: decoration, hidden from screen readers, so found by their mark. */
function glows(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-glows]')
  if (!element) throw new Error('The page has no glows')
  return element
}

const runningQueue: QueueStatusResponse = {
  ...idleQueue,
  running: {
    id: recordedGame.id,
    white_agent: recordedGame.white_agent.name,
    black_agent: recordedGame.black_agent.name,
  },
}

describe('The glows (T7)', () => {
  it('lean toward the side of the Game viewer whose Model is thinking', async () => {
    setPrefersReducedMotion(false)
    // After two Turns White thinks; its panel is at the left, under the blue glow.
    await openGame(running(2))

    expect(glows()).toHaveAttribute('aria-hidden', 'true')
    expect(glows()).toHaveAttribute('data-lean', 'start')
  })

  it('lean toward the right when Black is thinking', async () => {
    setPrefersReducedMotion(false)
    await openGame(running(1))

    expect(glows()).toHaveAttribute('data-lean', 'end')
  })

  it('rest when nobody is thinking', async () => {
    setPrefersReducedMotion(false)
    await openGame(recordedGame)

    expect(glows()).not.toHaveAttribute('data-lean')
  })

  it("lean toward the thinking side of Home's live Game", async () => {
    setPrefersReducedMotion(false)
    server.use(http.get('/api/queue', () => HttpResponse.json(runningQueue)))
    serveGame(running(1))
    open('/')

    await screen.findByRole('heading', { level: 1, name: /is thinking$/ })
    expect(glows()).toHaveAttribute('data-lean', 'end')
  })

  it('stay still under reduced motion', async () => {
    await openGame(running(2))

    expect(glows()).not.toHaveAttribute('data-lean')
  })
})

describe('The entrance (T9)', () => {
  it("fades a page's top-level blocks in from below, one after another", async () => {
    setPrefersReducedMotion(false)
    open('/experiments')

    const heading = await screen.findByRole('heading', { level: 1, name: 'Experiments' })
    expect(heading.closest('section')).toHaveClass('rise-in-children')
  })

  it("fades in the Experiment's blocks and its tiles", async () => {
    setPrefersReducedMotion(false)
    open(`/experiments/${baseline.id}`)

    const tiles = await screen.findByRole('list', { name: 'Overview' })
    expect(tiles).toHaveClass('rise-in-children')
    expect(tiles.parentElement).toHaveClass('rise-in-children')
  })

  it('does not fade the tiles in again when one is opened and closed', async () => {
    setPrefersReducedMotion(false)
    const user = userEvent.setup()
    open(`/experiments/${baseline.id}`)
    const games = within(await screen.findByRole('group', { name: 'Games' }))

    await user.click(games.getByRole('link'))
    await user.click(await screen.findByRole('link', { name: 'Back to overview' }))

    const tiles = await screen.findByRole('list', { name: 'Overview' })
    expect(tiles).not.toHaveClass('rise-in-children')
    expect(tiles.parentElement).not.toHaveClass('rise-in-children')
  })

  it("fades in Home's blocks and its Experiment cards", async () => {
    setPrefersReducedMotion(false)
    open('/')

    const heading = await screen.findByRole('heading', { level: 2, name: 'Your experiments' })
    const section = heading.closest('section')
    expect(section?.parentElement).toHaveClass('rise-in-children')
    // The first list is the cards'; each card lists its Agents.
    const [cards] = await within(present(section, 'experiments section')).findAllByRole('list')
    expect(cards).toHaveClass('rise-in-children')
  })

  it('fades in the Game viewer and its two Agent panels', async () => {
    setPrefersReducedMotion(false)
    await openGame(recordedGame)

    const scoreboard = screen.getByRole('region', { name: 'Scoreboard' })
    expect(scoreboard.parentElement).toHaveClass('rise-in-children')
    expect(screen.getByRole('region', { name: /\(White\)$/ })).toHaveClass('rise-in')
    expect(screen.getByRole('region', { name: /\(Black\)$/ })).toHaveClass('rise-in')
  })

  it('shows everything at once under reduced motion', async () => {
    open(`/experiments/${baseline.id}`)

    const tiles = await screen.findByRole('list', { name: 'Overview' })
    expect(tiles).not.toHaveClass('rise-in-children')
    expect(tiles.parentElement).not.toHaveClass('rise-in-children')
    expect(document.querySelector('.rise-in-children, .rise-in')).toBeNull()
  })
})

describe('Lines that draw themselves (T10)', () => {
  it('draws the advantage line of each Game', async () => {
    setPrefersReducedMotion(false)
    // The Experiment's one judged Game.
    open(`/experiments/${baseline.id}/games`)

    expect(await screen.findByRole('img', { name: /^Who was ahead/ })).toHaveClass('draw-in')
  })

  it('draws the story of the Game', async () => {
    setPrefersReducedMotion(false)
    await openGame(recordedGame, [latestEvaluationSet])

    const story = await screen.findByRole('figure', { name: /^The story of the game/ })
    expect(story.querySelector('.draw-in')).not.toBeNull()
  })

  it('shows them whole under reduced motion', async () => {
    await openGame(recordedGame, [latestEvaluationSet])

    const story = await screen.findByRole('figure', { name: /^The story of the game/ })
    expect(story.querySelector('.draw-in')).toBeNull()
  })
})

describe("The verdict's Accuracies (T11)", () => {
  it('count up for the eye while a screen reader has the final words from the start', async () => {
    setPrefersReducedMotion(false)
    await openGame(recordedGame, [latestEvaluationSet])

    const verdict = within(screen.getByRole('region', { name: 'Referee’s verdict' }))
    const final = await verdict.findByText('100% accuracy against 42%')
    expect(final).toHaveClass('sr-only')
    const counting = final.previousElementSibling
    expect(counting).toHaveAttribute('aria-hidden', 'true')
    expect(counting).not.toHaveTextContent('100% accuracy against 42%')
    await within(present(counting, 'counting text')).findByText('100%')
  })
})
