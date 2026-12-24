import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { openAt } from '@/test/openAt.tsx'
import { serveGames } from './testHelpers.tsx'
import { baseline, baselineGames, experimentGame } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { nth } from '@/shared/lib/nth.ts'

// The Experiment overview in Final mix's look (#257, research design §33.9, §33.11, §33.16, §33.17):
// the title row and its drawer, the tiles' finding-only titles, the measure bars of who is ahead,
// the latest two mini matches, the move-class bars, the one-hue heatmap and the cost meter.

const OVERVIEW = `/experiments/${baseline.id}`

// The default handlers (`@/test/server.ts`) serve `baseline`, its Games and its results.

function tile(topic: string): HTMLElement {
  return within(screen.getByRole('list', { name: 'Overview' })).getByRole('group', { name: topic })
}

/** The overview, once the results have given the tiles their findings. */
async function openOverview(): Promise<void> {
  openAt(OVERVIEW)
  await screen.findByRole('link', { name: 'claude-test is ahead so far' })
}

describe('the title row', () => {
  it('has the name, "Agents and setups" and "Play more games", and nothing under the name', async () => {
    openAt(OVERVIEW)

    expect(await screen.findByRole('heading', { level: 1, name: 'Baseline' })).toBeInTheDocument()
    // With the drawer closed, the status line's parts and the download are nowhere on the page.
    expect(screen.queryByText(/Opening suite/)).not.toBeInTheDocument()
    expect(screen.queryByText(/\$0\.4213 of/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /export bundle/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agents and setups' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Play more games' })).toBeInTheDocument()
  })

  it('offers no "Watch game" link while no Game is running', async () => {
    openAt(OVERVIEW)

    // The Games tile has its Games, none of them running.
    await screen.findByRole('link', { name: /^Game 1:/ })

    expect(screen.queryByRole('link', { name: /^Watch game/ })).not.toBeInTheDocument()
  })

  it('opens the queue form with its estimate from "Play more games"', async () => {
    openAt(OVERVIEW)

    await userEvent.click(await screen.findByRole('link', { name: 'Play more games' }))

    expect(await screen.findByRole('form', { name: 'Queue game pairs' })).toBeInTheDocument()
    expect(window.location.pathname).toBe(`${OVERVIEW}/games`)
  })

  it('offers "Watch game N" while a Game of the Experiment is running', async () => {
    const running = experimentGame({ id: nth(baselineGames, 1).id, pair: 1, status: 'running' })
    serveGames([nth(baselineGames, 0), running, nth(baselineGames, 2)])
    openAt(OVERVIEW)

    const watch = await screen.findByRole('link', { name: 'Watch game 2' })

    expect(watch).toHaveAttribute('href', `/games/${running.id}`)
  })
})

describe('the "Agents and setups" drawer', () => {
  it('holds the status, the Opening suite, the Agents and, last, the export bundle', async () => {
    openAt(OVERVIEW)

    await userEvent.click(await screen.findByRole('button', { name: 'Agents and setups' }))

    const drawer = await screen.findByRole('dialog', { name: 'Agents and setups' })
    expect(within(drawer).getByText('Active')).toBeInTheDocument()
    expect(within(drawer).getByText('v1')).toBeInTheDocument()
    expect(within(drawer).getByRole('table', { name: 'Agents' })).toBeInTheDocument()
    const links = within(drawer).getAllByRole('link')
    const download = links.at(-1)
    expect(download).toHaveAccessibleName('Download export bundle')
    expect(download).toHaveAttribute('href', `/api/experiments/${baseline.id}/export`)
    expect(download).toHaveAttribute('download')
  })
})

describe('the tiles', () => {
  it('are titled with the finding alone, in sentence case', async () => {
    await openOverview()

    expect(within(tile('Who is ahead')).queryByText('Who is ahead')).not.toBeInTheDocument()
    expect(within(tile('Games')).getByRole('heading')).toHaveAccessibleName(
      '3 of 6 games played so far',
    )
    expect(within(tile('Tool use')).getByRole('heading')).toHaveAccessibleName(
      'gpt-test makes more tool calls per turn so far',
    )
  })
})

describe('who is ahead, between two Agents', () => {
  it('compares them measure by measure instead of the win bar and Ratings', async () => {
    await openOverview()
    const ahead = tile('Who is ahead')

    const measures = within(ahead).getByRole('list', { name: 'Measures' })
    const items = within(measures).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'Accuracygpt-test 73%claude-test 61%',
      // gpt-test: 2 of 4 judged Moves best or great; claude-test: 2 of 5.
      'Best or great movesgpt-test 50%claude-test 40%',
      'Illegal tries per 100 turnsgpt-test 83claude-test 0',
      // 8 ms and 5 ms per Turn.
      'Average thinking time per movegpt-test 0.0 sclaude-test 0.0 s',
    ])
    expect(within(ahead).queryByRole('list', { name: 'Head to head' })).not.toBeInTheDocument()
    expect(within(ahead).queryByText('Ratings')).not.toBeInTheDocument()
  })

  it('names the exact term behind "illegal tries"', async () => {
    await openOverview()

    await userEvent.hover(
      within(tile('Who is ahead')).getByRole('button', { name: 'Illegal tries' }),
    )

    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Exact term: Illegal move attempt.',
    )
  })
})

describe('the Games tile', () => {
  /** Three Game pairs of `WHITE` and `BLACK`, all finished: the first two drawn, the third won by White. */
  function threePairs() {
    return [1, 2, 3].flatMap((pair) =>
      [WHITE, BLACK].map((white, index) =>
        experimentGame({
          id: `00000000-0000-4000-8000-0000000e${String(pair)}00${String(index)}`,
          pair,
          status: 'finished',
          white_agent: white,
          black_agent: white === WHITE ? BLACK : WHITE,
          result: pair === 3 && index === 0 ? '1-0' : '1/2-1/2',
          termination: pair === 3 && index === 0 ? 'checkmate' : 'stalemate',
        }),
      ),
    )
  }

  it('shows the two latest mini matches, newest first, with their scores', async () => {
    serveGames(threePairs())
    openAt(OVERVIEW)

    const matches = await screen.findByRole('list', { name: 'Mini matches started last' })
    const items = within(matches).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(nth(items, 0)).toHaveTextContent(/^Mini match 3/)
    expect(nth(items, 0)).toHaveTextContent('1½ : ½')
    expect(nth(items, 1)).toHaveTextContent(/^Mini match 2/)
    expect(nth(items, 1)).toHaveTextContent('1 : 1')
  })

  it('says how each Game ended, beside its final position, and links to it', async () => {
    openAt(OVERVIEW)

    const matches = await screen.findByRole('list', { name: 'Mini matches started last' })
    const single = nth(within(matches).getAllByRole('listitem'), 0)
    expect(single).toHaveTextContent(/^Single game/)
    expect(within(single).getByRole('img', { name: 'Game 1: final position' })).toBeInTheDocument()
    const link = within(single).getByRole('link', {
      name: 'Game 1: claude-test won by checkmate',
    })
    expect(link).toHaveAttribute('href', `/games/${nth(baselineGames, 0).id}`)
  })
})

describe('the play quality tile', () => {
  it('keeps the class symbols in the legend, without the Accuracy', async () => {
    await openOverview()
    const quality = tile('Play quality')

    const legend = within(quality).getByRole('list', { name: 'Move classes key' })
    expect(
      within(legend)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Great !!', 'Best ★', 'Good', 'Inaccurate ?!', 'Mistake ?', 'Blunder ??'])
    expect(quality).not.toHaveTextContent('Accuracy')
  })

  it('names the exact term behind "Inaccurate"', async () => {
    await openOverview()

    await userEvent.hover(within(tile('Play quality')).getByRole('button', { name: 'Inaccurate' }))

    expect(await screen.findByRole('tooltip')).toHaveTextContent('Exact term: Inaccuracy.')
  })
})

describe('the tool use tile', () => {
  it('tints its cells in one blue hue', async () => {
    await openOverview()
    const tools = tile('Tool use')

    const cells = within(within(tools).getByRole('table')).getAllByRole('cell')
    for (const cell of cells) {
      expect(cell.getAttribute('style')).toContain('var(--heatmap)')
    }
  })

  it('says "uses per turn" under its cells', async () => {
    await openOverview()

    expect(
      within(tile('Tool use')).getByRole('button', { name: 'Uses per turn' }),
    ).toBeInTheDocument()
  })
})

describe('the cost tile', () => {
  it('gives the spend against the spending cap', async () => {
    await openOverview()

    expect(tile('Cost')).toHaveTextContent('4.2% of the $10.00 spending cap')
  })
})

describe('the scoreboard', () => {
  it('gives each Agent its accuracy', async () => {
    await openOverview()

    const scoreboard = screen.getByRole('region', { name: 'Scoreboard' })
    expect(within(scoreboard).getByRole('group', { name: WHITE.name })).toHaveTextContent(
      '73% accuracy',
    )
    expect(within(scoreboard).getByRole('group', { name: BLACK.name })).toHaveTextContent(
      '61% accuracy',
    )
  })

  it('counts the games played', async () => {
    await openOverview()

    const scoreboard = screen.getByRole('region', { name: 'Scoreboard' })
    expect(await within(scoreboard).findByText('3 games played')).toBeInTheDocument()
  })
})
