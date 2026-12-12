import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '@/app/App.tsx'
import type { GameResponse as Game } from '@/shared/api/contract.ts'
import { latestEvaluationSet, type EvaluationSet } from '@/test/fixtures/evaluation.ts'
import { AFTER_E5, recordedGame } from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'
import { EVALUATION_POLL_INTERVAL_MS } from './api/evaluations.ts'

// The place under the board once a Game has ended (#213): the Referee's verdict and the Game's story.

beforeAll(() => import('@/features/games'))

/** Serves the Game, and its Evaluation sets as `answers` in turn, then the last. */
function serveGame(game: Game, ...answers: EvaluationSet[][]) {
  let served = 0
  server.use(
    http.get(`/api/games/${game.id}`, () => HttpResponse.json(game)),
    http.get(`/api/games/${game.id}/evaluations`, () => {
      const answer = nth(answers, Math.min(served, answers.length - 1))
      served += 1
      return HttpResponse.json(answer)
    }),
  )
}

/** Opens the recorded Game; returns the place under the board where the verdict goes. */
async function openVerdict() {
  window.history.pushState({}, '', `/games/${recordedGame.id}`)
  render(<App queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} />)
  return within(await screen.findByRole('region', { name: 'Referee’s verdict' }))
}

describe('Game viewer verdict', () => {
  it('says the referee is reviewing, then shows the verdict without a reload', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    serveGame(recordedGame, [], [latestEvaluationSet])
    const verdict = await openVerdict()
    expect(await verdict.findByText('The referee is reviewing the game')).toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(EVALUATION_POLL_INTERVAL_MS))

    expect(await verdict.findByText('gpt-test (White) played better')).toBeInTheDocument()
    expect(verdict.queryByText('The referee is reviewing the game')).not.toBeInTheDocument()
  })

  it.each<[string, Game['result'], number | null, number | null, string, string]>([
    [
      'the better player won',
      '1-0',
      80.04,
      61.5,
      'gpt-test (White) played better',
      'Accuracy: White 80.0, Black 61.5',
    ],
    [
      'the better player lost',
      '1-0',
      61.5,
      80,
      'claude-test (Black) played better, but gpt-test (White) won',
      'Accuracy: White 61.5, Black 80.0',
    ],
    [
      'the better player only drew',
      '1/2-1/2',
      80,
      78,
      'gpt-test (White) played better, but the Game was drawn',
      'Accuracy: White 80.0, Black 78.0',
    ],
    [
      'the gap is under 2 points',
      '0-1',
      79.9,
      78,
      'The two sides were evenly matched',
      'Accuracy: White 79.9, Black 78.0',
    ],
    [
      'one side has no judged Move',
      '1-0',
      90,
      null,
      'Play cannot be compared: Black has no judged Move',
      'Accuracy: White 90.0, Black –',
    ],
    [
      'neither side has a judged Move',
      '1-0',
      null,
      null,
      'Play cannot be compared: neither side has a judged Move',
      'Accuracy: White –, Black –',
    ],
  ])(
    'names who played better with both Accuracies when %s',
    async (_, result, white, black, headline, accuracies) => {
      const { totals } = latestEvaluationSet
      serveGame({ ...recordedGame, result }, [
        {
          ...latestEvaluationSet,
          totals: {
            ...totals,
            white: { ...totals.white, accuracy: white },
            black: { ...totals.black, accuracy: black },
          },
          moves: white === null ? [] : latestEvaluationSet.moves,
        },
      ])

      const verdict = await openVerdict()

      expect(await verdict.findByRole('heading', { name: headline })).toBeInTheDocument()
      expect(verdict.getByText(accuracies)).toBeInTheDocument()
    },
  )

  it('names the turning point, marks it on the graph and goes to its Turn', async () => {
    serveGame(recordedGame, [latestEvaluationSet])
    const user = userEvent.setup()
    const verdict = await openVerdict()
    const graph = within(await verdict.findByRole('figure', { name: /^The story of the Game/ }))
    expect(
      graph.getByRole('button', { name: '1… e5: White +0.30, turning point' }),
    ).toBeInTheDocument()
    expect(graph.getByText('Turning point')).toBeInTheDocument()

    await user.click(verdict.getByRole('button', { name: 'Turning point: 1… e5 Mistake' }))

    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent(`FEN: ${AFTER_E5}`)
    expect(verdict.getByRole('figure', { name: /^The story of the Game/ })).toBeInTheDocument()
  })

  it.each([
    [0.0999, false],
    [0.1, true],
  ])('with a largest loss of %s, has a turning point: %s', async (loss, expected) => {
    serveGame(recordedGame, [
      {
        ...latestEvaluationSet,
        moves: latestEvaluationSet.moves.map((move) => ({
          ...move,
          loss: move.ply === 2 ? loss : 0,
        })),
      },
    ])

    const verdict = await openVerdict()

    await verdict.findByRole('figure')
    expect(verdict.queryByRole('button', { name: /^Turning point/ }) !== null).toBe(expected)
    expect(verdict.queryByText('This Game had no single turning point.') === null).toBe(expected)
  })

  it('gives every graph value to the keyboard: one Tab stop, and ← / → take the focus along', async () => {
    serveGame(recordedGame, [latestEvaluationSet])
    const user = userEvent.setup()
    const verdict = await openVerdict()
    const figure = await verdict.findByRole('figure', { name: /^The story of the Game/ })
    await user.click(within(figure).getByRole('button', { name: /^2\. Nf3/ }))

    await user.keyboard('{ArrowLeft}')

    expect(within(figure).getByRole('button', { name: /^1… e5/ })).toHaveFocus()
    expect(figure.querySelectorAll('[tabindex="0"]')).toHaveLength(1)
  })

  it('switches between the verdict and the strip of Turns', async () => {
    serveGame(recordedGame, [latestEvaluationSet])
    const user = userEvent.setup()
    await openVerdict()
    expect(screen.queryByRole('list', { name: 'Turns' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show every Turn' }))

    expect(screen.getByRole('list', { name: 'Turns' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Referee’s verdict' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show the verdict' }))

    expect(screen.getByRole('region', { name: 'Referee’s verdict' })).toBeInTheDocument()
  })

  it('says so when the Evaluation sets could not be loaded, and tries again', async () => {
    serveGame(recordedGame, [latestEvaluationSet])
    server.use(
      http.get(
        `/api/games/${recordedGame.id}/evaluations`,
        () => problem(500, 'internal_error', 'Unexpected error'),
        { once: true },
      ),
    )
    const user = userEvent.setup()
    const verdict = await openVerdict()
    expect(await verdict.findByRole('alert')).toHaveTextContent(
      'The verdict could not be loaded: Something went wrong on the server.',
    )
    expect(verdict.queryByText('The referee is reviewing the game')).not.toBeInTheDocument()

    await user.click(verdict.getByRole('button', { name: 'Try again' }))

    expect(
      await verdict.findByRole('heading', { name: 'gpt-test (White) played better' }),
    ).toBeInTheDocument()
  })

  it('has no verdict for an aborted Game, only its strip of Turns', async () => {
    serveGame(
      {
        ...recordedGame,
        status: 'aborted',
        result: null,
        termination: null,
        forfeit_reason: null,
      },
      [],
    )
    window.history.pushState({}, '', `/games/${recordedGame.id}`)
    render(<App queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} />)

    expect(await screen.findByRole('list', { name: 'Turns' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show the verdict' })).not.toBeInTheDocument()
  })
})
