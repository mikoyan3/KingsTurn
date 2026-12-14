import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import type { GameResponse as Game } from '@/shared/api/contract.ts'
import {
  latestEvaluationSet,
  olderEvaluationSet,
  type EvaluationSet,
} from '@/test/fixtures/evaluation.ts'
import { recordedGame, recordedTurn, toolCall } from '@/test/fixtures/game.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'

// The Game viewer in Final mix's look (#254, research design §33): the scoreboard in solid Model
// fills, the Agent panels with their timeline of steps, the dock, the strip and the verdict.

// Load the Game viewer and the verdict's chart up front (#270): the chart sits behind its own
// `lazy()`, so preloading the feature alone left the first test that draws it transforming
// Recharts inside its `findBy…` budget, which a busy full run overran.
beforeAll(() =>
  Promise.all([import('@/features/games'), import('./components/WinningChancesGraph.tsx')]),
)

/** Serves the Game and, as its Evaluation sets, `evaluations`. */
function serveGame(game: Game, evaluations: EvaluationSet[] = []) {
  server.use(
    http.get(`/api/games/${game.id}`, () => HttpResponse.json(game)),
    http.get(`/api/games/${game.id}/evaluations`, () => HttpResponse.json(evaluations)),
  )
}

async function openGame() {
  window.history.pushState({}, '', `/games/${recordedGame.id}`)
  render(<App queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} />)
  return screen.findByRole('region', { name: 'Scoreboard' })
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

/** The recorded Game with Lineup names: GPT-4.1 mini plays White, Llama 3.3 Black. */
const named: Game = {
  ...recordedGame,
  white_agent: {
    ...recordedGame.white_agent,
    model: 'gpt-4.1-mini',
    model_display_name: 'GPT-4.1 mini',
    model_short_name: 'GPT',
    name: 'gpt-4.1-mini · board and move testing',
  },
  black_agent: {
    ...recordedGame.black_agent,
    model: 'Llama-3.3-70B-Instruct',
    model_display_name: 'Llama 3.3',
    model_short_name: 'Llama',
    name: 'Llama-3.3-70B-Instruct · move only',
  },
}

const panel = (name: RegExp) => screen.getByRole('region', { name })
const strip = () => screen.getByRole('list', { name: 'Turns' })

async function openStrip(game: Game) {
  serveGame(game)
  const user = userEvent.setup()
  await openGame()
  await user.click(screen.getByRole('button', { name: 'Show every turn' }))
  return user
}

describe("Final mix's scoreboard", () => {
  it('fills each side with its Model, named by display name, with its colour and setup under it', async () => {
    serveGame(named)

    const scoreboard = await openGame()

    const white = within(scoreboard).getByRole('group', {
      name: 'GPT-4.1 mini · board and move testing',
    })
    const black = within(scoreboard).getByRole('group', { name: 'Llama 3.3 · move only' })
    expect(within(white).getByText('GPT-4.1 mini')).toBeInTheDocument()
    expect(within(white).getByText('White, board and move testing')).toBeInTheDocument()
    expect(within(black).getByText('Black, move only')).toBeInTheDocument()
    // jsdom drops `var()` from a computed style, so the fill is read from the element's own style.
    expect(white.getAttribute('style')).toContain(
      'background-color: var(--model-gpt-fill); color: var(--model-gpt-fill-text)',
    )
    expect(black.getAttribute('style')).toContain(
      'background-color: var(--model-llama-fill); color: var(--model-llama-fill-text)',
    )
    expect(await within(scoreboard).findByText('Match score')).toBeInTheDocument()
  })

  it('dims the side that is not thinking', async () => {
    serveGame({
      ...running(2),
      white_agent: named.white_agent,
      black_agent: named.black_agent,
    })

    const scoreboard = await openGame()

    const white = within(scoreboard).getByRole('group', { name: /^GPT-4\.1 mini/ })
    const black = within(scoreboard).getByRole('group', { name: /^Llama 3\.3/ })
    expect(black).toHaveStyle({ filter: 'saturate(0.7) brightness(0.84)' })
    expect(white).not.toHaveStyle({ filter: 'saturate(0.7) brightness(0.84)' })
  })
})

describe("Final mix's Agent panels", () => {
  it('heads a played Turn with its move number and real thinking time, the Move last in bold', async () => {
    const user = await openStrip(recordedGame)
    await user.click(within(strip()).getByRole('button', { name: /^2\. Nf3/ }))

    const white = panel(/\(White\)$/)
    expect(within(white).getByText('Move 2, thought for 0.9 s')).toBeInTheDocument()
    const black = panel(/\(Black\)$/)
    expect(within(black).getByText('Move 1, thought for 1.8 s')).toBeInTheDocument()
    const steps = within(black).getByRole('list', { name: 'Steps' })
    const items = within(steps).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'Tried e7e4The pawn cannot move there.',
      'Played e5',
    ])
    expect(within(nth(items, 1)).getByText('Played e5').tagName).toBe('STRONG')
  })

  it('shows what each Tool answered under its step', async () => {
    const tested: Game = {
      ...recordedGame,
      turns: recordedGame.turns.map((played) =>
        played.ply === 3
          ? {
              ...played,
              tool_calls: [
                toolCall({
                  sequence: 1,
                  name: 'try_move',
                  arguments: JSON.stringify({ move: 'Nf3' }),
                  result: 'After Nf3:\nFEN: x\nBlack has 27 legal replies (27): a6 a5',
                }),
                ...recordedTurn(2).tool_calls.map((call) => ({ ...call, sequence: 2 })),
              ],
            }
          : played,
      ),
    }
    const user = await openStrip(tested)
    await user.click(within(strip()).getByRole('button', { name: /^2\. Nf3/ }))

    const steps = within(panel(/\(White\)$/)).getByRole('list', { name: 'Steps' })
    const [first] = within(steps).getAllByRole('listitem')
    expect(within(first as HTMLElement).getByText('Tested Nf3')).toBeInTheDocument()
    expect(
      within(first as HTMLElement).getByText('The opponent has 27 replies'),
    ).toBeInTheDocument()
  })

  it('heads the thinking Agent "Move n, thinking"', async () => {
    serveGame(running(2))
    await openGame()

    expect(
      within(panel(/\(White\)$/)).getByRole('status', { name: 'Move 2, thinking' }),
    ).toBeInTheDocument()
    expect(within(panel(/\(Black\)$/)).queryByRole('status')).not.toBeInTheDocument()
  })

  it('says an Agent is waiting for its first turn', async () => {
    serveGame({ ...running(0), status: 'queued' })
    await openGame()

    expect(panel(/\(White\)$/)).toHaveTextContent('Waiting for its first turn')
    expect(panel(/\(Black\)$/)).toHaveTextContent('Waiting for its first turn')
  })
})

describe("Final mix's dock", () => {
  it('says which Move is on the board, who played it, and that the Game is over', async () => {
    const user = await openStrip(named)
    await user.click(within(strip()).getByRole('button', { name: /^2\. Nf3/ }))

    const playback = screen.getByRole('group', { name: 'Playback' })
    expect(screen.getByText('Move 2: GPT plays Nf3')).toBeInTheDocument()
    expect(screen.getByText('Game over')).toBeInTheDocument()
    const play = within(playback).getByRole('button', { name: 'Play' })
    expect(play.textContent).toBe('')
  })

  it('says how far behind the real game the viewer is', async () => {
    serveGame(running(2))
    await openGame()

    expect(screen.getByText('Live')).toBeInTheDocument()
  })
})

describe("Final mix's strip", () => {
  it('labels each row with its piece and short name', async () => {
    await openStrip(named)

    expect(screen.getByRole('img', { name: 'White' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Black' })).toBeInTheDocument()
    expect(screen.getByText('GPT')).toBeInTheDocument()
    expect(screen.getByText('Llama')).toBeInTheDocument()
  })

  it('has a block per step and one for the Move, an illegal try hollow', async () => {
    await openStrip(recordedGame)

    const blocks = (name: RegExp) =>
      [...within(strip()).getByRole('button', { name }).querySelectorAll('[data-block]')].map(
        (block) => block.getAttribute('data-block'),
      )
    expect(blocks(/^1\. e4/)).toEqual(['illegal', 'move'])
    expect(blocks(/^2\. Nf3/)).toEqual(['move'])
    expect(blocks(/^2… Forfeit/)).toEqual(['illegal', 'illegal'])
    expect(within(strip()).getByRole('button', { name: /^1\. e4/ })).toHaveAccessibleName(
      '1. e4: 1 step, 1 illegal try',
    )
    expect(
      screen.getByText(/Each column is a turn, each block a step\. A hollow red block is an/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'illegal try' })).toBeInTheDocument()
  })
})

describe("Final mix's verdict", () => {
  it("names the referee's verdict, who played better and whole-number Accuracies", async () => {
    serveGame(named, [latestEvaluationSet])
    await openGame()

    const verdict = within(screen.getByRole('region', { name: 'Referee’s verdict' }))
    expect(
      await verdict.findByRole('heading', { name: 'GPT-4.1 mini played better' }),
    ).toBeInTheDocument()
    expect(verdict.getByText('Referee’s verdict')).toBeInTheDocument()
    expect(verdict.getByText('100% accuracy against 42%')).toBeInTheDocument()
    expect(
      verdict.getByRole('button', { name: 'Turning point: Llama plays e5 on move 1' }),
    ).toBeInTheDocument()
    const story = await verdict.findByRole('figure', { name: /^The story of the game/ })
    expect(within(story).getByText('GPT ahead')).toBeInTheDocument()
    expect(within(story).getByText('Llama ahead')).toBeInTheDocument()
  })

  it('says how many moves the referee is checking', async () => {
    serveGame(recordedGame, [])
    await openGame()

    const verdict = within(screen.getByRole('region', { name: 'Referee’s verdict' }))
    expect(
      await verdict.findByRole('heading', { name: 'The referee is reviewing the game' }),
    ).toBeInTheDocument()
    expect(verdict.getByText('Checking 3 moves')).toBeInTheDocument()
  })
})

describe("Final mix's drawer", () => {
  /** Opens the Game and its "Moves and details" drawer. */
  async function openDrawer(game: Game = recordedGame, evaluations: EvaluationSet[] = []) {
    serveGame(game, evaluations)
    const user = userEvent.setup()
    await openGame()
    await user.click(screen.getByRole('button', { name: 'Moves and details' }))
    return { user, drawer: screen.getByRole('dialog', { name: 'Moves and details' }) }
  }

  it('closes with its close button', async () => {
    const { user, drawer } = await openDrawer()

    await user.click(within(drawer).getByRole('button', { name: 'Close' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('lists the moves one move number to a row, White then Black, the current one marked', async () => {
    const { drawer } = await openDrawer()

    const rows = within(within(drawer).getByRole('list', { name: 'Moves' })).getAllByRole(
      'listitem',
    )
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('button')
          .map((b) => b.textContent),
      ),
    ).toEqual([
      ['1. e4', '1… e5'],
      ['2. Nf3', '2… Forfeit'],
    ])
    expect(within(drawer).getByRole('button', { name: '2… Forfeit' })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  it('explains the move-class symbols under the moves once the referee has judged the game', async () => {
    const { user, drawer } = await openDrawer(recordedGame, [latestEvaluationSet])

    const key = await within(drawer).findByText(
      (_, element) =>
        element?.tagName === 'P' &&
        element.textContent === '!! great, ★ best, ?! inaccurate, ? mistake, ?? blunder',
    )

    await user.hover(within(key).getByRole('button', { name: 'inaccurate' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Inaccuracy.')
  })

  it('says the referee marks the moves later while it has not judged the game', async () => {
    const { drawer } = await openDrawer()

    expect(
      within(drawer).getByText('The referee marks good and bad moves when the game is over.'),
    ).toBeInTheDocument()
  })

  it('puts the moves first, then the chosen move’s details, the referee, the summary and the PGN', async () => {
    const { drawer } = await openDrawer(recordedGame, [latestEvaluationSet])
    const inDrawer = within(drawer)
    await inDrawer.findByRole('group', { name: 'Referee' })

    const order = [
      inDrawer.getByRole('list', { name: 'Moves' }),
      inDrawer.getByRole('button', { name: 'Technical details of Forfeit' }),
      inDrawer.getByRole('group', { name: 'Referee' }),
      inDrawer.getByRole('button', { name: 'Game summary' }),
      inDrawer.getByRole('link', { name: 'Download PGN' }),
    ]
    for (const [earlier, later] of order.slice(0, -1).map((el, i) => [el, nth(order, i + 1)])) {
      expect(earlier?.compareDocumentPosition(later as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    }
  })

  it('names the technical details after the chosen move', async () => {
    const { user, drawer } = await openDrawer()

    await user.click(within(drawer).getByRole('button', { name: '1. e4' }))

    expect(within(drawer).getByRole('button', { name: 'Technical details of e4' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('calls Illegal move attempts illegal tries in the trace, with the exact term a focus away', async () => {
    const { user, drawer } = await openDrawer()
    await user.click(within(drawer).getByRole('button', { name: '1. e4' }))
    await user.click(within(drawer).getByRole('button', { name: 'Technical details of e4' }))
    const stats = within(drawer).getByRole('region', { name: 'Turn statistics' })

    await user.hover(within(stats).getByRole('button', { name: 'Illegal tries' }))

    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Illegal move attempt.')
  })

  it('groups the best-move switch, off at first, under the referee, with no set choice for one set', async () => {
    const { drawer } = await openDrawer(recordedGame, [latestEvaluationSet])

    const referee = await within(drawer).findByRole('group', { name: 'Referee' })
    expect(within(referee).getByRole('switch', { name: 'Show the best move' })).not.toBeChecked()
    expect(within(referee).queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('offers the evaluation set choice when the game has more than one', async () => {
    const { drawer } = await openDrawer(recordedGame, [olderEvaluationSet, latestEvaluationSet])

    const referee = await within(drawer).findByRole('group', { name: 'Referee' })
    expect(within(referee).getByRole('combobox', { name: 'Evaluation set' })).toBeInTheDocument()
  })

  it('keeps the game summary closed until it is opened', async () => {
    const { user, drawer } = await openDrawer(recordedGame, [latestEvaluationSet])
    const toggle = within(drawer).getByRole('button', { name: 'Game summary' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(within(drawer).queryByRole('region', { name: 'Game summary' })).not.toBeInTheDocument()

    await user.click(toggle)

    expect(within(drawer).getByRole('region', { name: 'Game summary' })).toBeInTheDocument()
  })
})
