import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeAll, describe, expect, it } from 'vitest'
import { latestEvaluationSet, olderEvaluationSet } from '@/test/fixtures/evaluation.ts'
import { AFTER_E5, recordedGame } from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { recordRequests, server } from '@/test/server.ts'
import { openDetails, openGame, serveGame } from './viewerTesting.tsx'

// What the Game viewer shows of the Referee's Evaluations outside the verdict
// (GameViewerVerdict.test.tsx): the class marks, the graph, the best move and the Game summary.

// Load the Game viewer and the verdict's chart up front (#270): the chart sits behind its own
// `lazy()`, so preloading the feature alone left the first test that draws it transforming
// Recharts inside its `findBy…` budget, which a busy full run overran.
beforeAll(() =>
  Promise.all([import('@/features/games'), import('./components/WinningChancesGraph.tsx')]),
)

/** Opens the drawer and its closed "Game summary", and returns the summary. */
async function openSummary(user = userEvent.setup()) {
  await openDetails(user)
  await user.click(screen.getByRole('button', { name: 'Game summary' }))
  return screen.getByRole('region', { name: 'Game summary' })
}

describe('Game viewer with the Referee Evaluations', () => {
  it('marks each judged move with its class symbol, named for screen readers', async () => {
    serveGame(recordedGame, [olderEvaluationSet, latestEvaluationSet])

    openGame()
    await openDetails()

    const moves = await screen.findByRole('list', { name: 'Moves' })
    await within(moves).findByRole('button', { name: '1. e4 Best move' })
    // The latest set is shown: it calls e5 a Mistake (the older one an Inaccuracy).
    const buttons = ['1. e4 Best move', '1… e5 Mistake', '2. Nf3 Great move', '2… Forfeit'].map(
      (name) => within(moves).getByRole('button', { name }),
    )
    // The symbols are what is seen; the names are hidden from sight.
    expect(
      buttons.map((button) => button.querySelector('[aria-hidden="true"]')?.textContent),
    ).toEqual(['★', '?', '!!', undefined])
  })

  it('selects a move by clicking its point on the Winning-chances graph', async () => {
    serveGame(recordedGame, [latestEvaluationSet])
    const user = userEvent.setup()
    openGame()

    const graph = await screen.findByRole('figure', { name: /winning chances for White/ })
    // One point per judged move, from White's view: after e5 Black stands at −0.30, White +0.30.
    expect(
      within(graph)
        .getAllByRole('button')
        .map((point) => point.getAttribute('aria-label')),
    ).toEqual(['1. e4: White +0.05', '1… e5: White +0.30, turning point', '2. Nf3: White +0.30'])

    await user.click(within(graph).getByRole('button', { name: /^1… e5/ }))

    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent(`FEN: ${AFTER_E5}`)
    // The graph is one Tab stop: the selected point.
    expect(
      within(graph)
        .getAllByRole('button')
        .filter((point) => point.getAttribute('tabindex') === '0')
        .map((point) => point.getAttribute('aria-label')),
    ).toEqual(['1… e5: White +0.30, turning point'])
    await openDetails(user)
    expect(screen.getByRole('button', { name: '1… e5 Mistake' })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  it("draws the Referee's best move as an arrow only when it is switched on", async () => {
    serveGame(recordedGame, [latestEvaluationSet])
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    await user.click(await screen.findByRole('button', { name: '1… e5 Mistake' }))
    const board = screen.getByRole('figure', { name: 'Board' })
    const toggle = screen.getByRole('switch', { name: 'Show the best move' })

    expect(toggle).not.toBeChecked()
    expect(board).not.toHaveTextContent('Referee best move')

    await user.click(toggle)

    // The move the Referee preferred where Black played e5.
    expect(board).toHaveTextContent('Referee best move: c7 to c5.')

    await user.click(screen.getByRole('button', { name: '2… Forfeit' }))

    expect(board).not.toHaveTextContent('Referee best move') // a Forfeit has no judged move
  })

  it('sums the Game up: its result, how it ended and the totals of each Agent', async () => {
    serveGame(recordedGame, [latestEvaluationSet])
    openGame()

    const summary = await openSummary()
    expect(within(summary).getByText('1-0')).toBeInTheDocument()
    expect(within(summary).getByText('Forfeit: illegal move limit')).toBeInTheDocument()
    const table = await within(summary).findByRole('table', { name: 'Move quality by agent' })
    expect(
      within(table)
        .getAllByRole('row')
        .map((row) => [...row.children].map((cell) => cell.textContent)),
    ).toEqual([
      ['', 'GPT baseline (White)', 'Claude baseline (Black)'],
      ['Accuracy', '100.0', '41.5'],
      ['Avg centipawn loss', '0', '120'],
      // Each class shows its symbol, hidden from screen readers, and its name.
      ['!! Great move', '1', '0'],
      ['★ Best move', '1', '0'],
      ['?! Inaccuracy', '0', '0'],
      ['? Mistake', '0', '1'],
      ['?? Blunder', '0', '0'],
      ['Illegal tries', '1', '3'],
    ])
  })

  it('sums up a Game the Referee has not judged with its result alone', async () => {
    serveGame(recordedGame, [])
    openGame()

    const summary = await openSummary()
    expect(within(summary).getByText('1-0')).toBeInTheDocument()
    expect(
      within(summary).getByText('The referee has not reviewed this game yet.'),
    ).toBeInTheDocument()
    expect(within(summary).queryByRole('table')).not.toBeInTheDocument()
  })

  it('says so when the Evaluation sets could not be loaded, not that the Game is unjudged', async () => {
    server.use(
      http.get(`/api/games/${recordedGame.id}`, () => HttpResponse.json(recordedGame)),
      http.get(`/api/games/${recordedGame.id}/evaluations`, () =>
        problem(500, 'internal_error', 'Unexpected error'),
      ),
    )
    openGame()

    const summary = await openSummary()
    expect(await within(summary).findByRole('alert')).toHaveTextContent(
      "The referee's evaluation sets could not be loaded: Something went wrong on the server.",
    )
    expect(
      within(summary).queryByText('The referee has not reviewed this game yet.'),
    ).not.toBeInTheDocument()
  })

  it('does not ask for the Evaluations of an aborted Game, which is never evaluated', async () => {
    serveGame({
      ...recordedGame,
      status: 'aborted',
      result: null,
      termination: null,
    })
    const requests = recordRequests()
    openGame()

    await openSummary()

    expect(requests).toContain(`GET /api/games/${recordedGame.id}`)
    expect(requests).not.toContain(`GET /api/games/${recordedGame.id}/evaluations`)
  })

  it('shows the newest Evaluation set and lets an older one be chosen', async () => {
    serveGame(recordedGame, [olderEvaluationSet, latestEvaluationSet])
    const user = userEvent.setup()
    openGame()
    await openDetails(user)
    const picker = await screen.findByRole('combobox', { name: 'Evaluation set' })

    expect(
      within(picker)
        .getAllByRole('option')
        .map((option) => option.textContent.replace(/^\S+ \S+ · /, '')),
    ).toEqual(['Stockfish 15.1 · 1,000,000 nodes', 'Stockfish 15.1 · 20,000 nodes'])
    expect(screen.getByRole('button', { name: '1… e5 Mistake' })).toBeInTheDocument()

    await user.selectOptions(picker, olderEvaluationSet.id)

    expect(screen.getByRole('button', { name: '1… e5 Inaccuracy' })).toBeInTheDocument()
  })
})
