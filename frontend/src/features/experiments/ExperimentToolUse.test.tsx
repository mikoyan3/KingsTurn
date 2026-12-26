import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { LeaderboardRow } from './api.ts'
import { openAt } from '@/test/openAt.tsx'
import { offLineupAgent, serveExperiment, serveResults } from './testHelpers.tsx'
import { baseline } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { tableRows } from '@/test/tableRows.ts'

const HEATMAP = 'Tool calls per turn'

// The default handlers (`@/test/server.ts`) serve `baselineResults` for `baseline`, whose Agents
// have these Tools: play a move, see the board, list legal moves.
function open(path: '' | '/tools'): void {
  openAt(`/experiments/${baseline.id}${path}`)
}

const OBSERVE = ['submit_move', 'get_board', 'get_legal_moves']
const BARE = ['submit_move']

/** Gives the Agents, WHITE then BLACK, these Tools. */
function offerTools(white: readonly string[], black: readonly string[]): void {
  const agents = baseline.agents.map((agent) => ({
    ...agent,
    harness_version: {
      ...agent.harness_version,
      tool_set: 'custom',
      tools: [...(agent.id === WHITE.id ? white : black)],
    },
  }))
  serveExperiment({ agents })
}

/** Serves the results with BLACK's row changed. */
function serveBlackRow(change: Partial<LeaderboardRow>): void {
  const leaderboard = baselineResults.leaderboard.map((row) =>
    row.agent.id === BLACK.id ? { ...row, ...change } : row,
  )
  serveResults({ leaderboard })
}

const routineOf = (agent: string) =>
  screen.findByRole('region', { name: `The usual routine of ${agent}` })

describe('the heatmap of tool use', () => {
  it('shows the calls per Turn of every offered Tool by its plain name, unused ones too', async () => {
    open('/tools')

    expect(await tableRows(HEATMAP)).toEqual([
      {
        Agent: WHITE.model,
        'Play a move': '1.20',
        'See the board': '0.40',
        'List legal moves': '0.00',
        'All tools': '1.60',
      },
      {
        Agent: BLACK.model,
        'Play a move': '1.00',
        'See the board': '0.00',
        'List legal moves': '0.00',
        'All tools': '1.00',
      },
    ])
  })

  it('has the real name of each Tool one focus away', async () => {
    const user = userEvent.setup()
    open('/tools')
    const table = await screen.findByRole('table', { name: HEATMAP })
    const name = within(table).getByRole('button', { name: 'See the board' })

    within(table).getByRole('button', { name: 'Play a move' }).focus()
    await user.tab()

    expect(name).toHaveFocus()
    expect(name).toHaveAccessibleDescription('Real name: get_board.')
  })

  it('offers no tooltip for a Tool that is shown by its real name already', async () => {
    offerTools([...OBSERVE, 'scout_square'], OBSERVE)
    open('/tools')
    const table = await screen.findByRole('table', { name: HEATMAP })

    expect(within(table).getByRole('columnheader', { name: 'scout_square' })).toBeInTheDocument()
    expect(within(table).queryByRole('button', { name: 'scout_square' })).not.toBeInTheDocument()
  })

  it('tells a Tool that was not offered from one that was not used', async () => {
    offerTools(OBSERVE, BARE)
    open('/tools')

    const [, second] = await tableRows(HEATMAP)
    expect(second).toEqual({
      Agent: BLACK.model,
      'Play a move': '1.00',
      'See the board': 'not offered',
      'List legal moves': 'not offered',
      'All tools': '1.00',
    })
  })

  it('keeps a Tool the Model called without having it, by its real name if unknown', async () => {
    serveBlackRow({ tool_calls_per_turn_by_tool: { submit_move: 1, resign: 0.2 } })
    open('/tools')

    const [first, second] = await tableRows(HEATMAP)
    expect(first?.resign).toBe('not offered')
    expect(second?.resign).toBe('0.20not offered')
  })

  it('does not round a rare call down to no call', async () => {
    serveBlackRow({ tool_calls_per_turn_by_tool: { submit_move: 1, get_board: 0.004 } })
    open('/tools')

    expect((await tableRows(HEATMAP))[1]?.['See the board']).toBe('<0.01')
  })

  const UNPLAYED = {
    games: 0,
    turns: 0,
    tool_calls_per_turn: null,
    tool_calls_per_turn_by_tool: {},
    tool_sequences: [],
  }

  it('shows a dash, not 0, for an Agent that has played no Turn', async () => {
    serveBlackRow(UNPLAYED)
    open('/tools')

    expect((await tableRows(HEATMAP))[1]).toEqual({
      Agent: BLACK.model,
      'Play a move': '—',
      'See the board': '—',
      'List legal moves': '—',
      'All tools': '—',
    })
  })

  it('says that no turn was played where the routine would be', async () => {
    serveBlackRow(UNPLAYED)
    open('/tools')

    expect(await routineOf(BLACK.model)).toHaveTextContent('No turn played yet')
  })

  it('is in the closed tile with the three most used Tools', async () => {
    const six = [...OBSERVE, 'get_move_history', 'get_game_state', 'try_move']
    offerTools(six, six)
    serveBlackRow({
      tool_calls_per_turn_by_tool: { submit_move: 1, try_move: 0.5, get_game_state: 0.3 },
    })
    open('')

    const tile = await screen.findByRole('group', { name: 'Tool use' })
    const heatmap = await within(tile).findByRole('table', { name: HEATMAP })
    expect(
      within(heatmap)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['Agent', 'Play a move', 'See the board', 'Test a move'])
    expect(tile).toHaveTextContent('Uses per turn, and 3 more tools')
  })
})

describe('the closed tile of more than four Agents', () => {
  it('chooses the Tools by the Agents it shows', async () => {
    const [first] = baselineResults.leaderboard
    const [agent] = baseline.agents
    if (!first || !agent) throw new Error('no fixture row')
    const rows = [1, 2, 3, 4, 5].map((n) => ({
      ...first,
      agent: offLineupAgent(n, `model-${String(n)}`),
      tool_calls_per_turn_by_tool:
        n === 5
          ? { submit_move: 1, lookup_opening: 3 }
          : { submit_move: 1, get_board: 0.5, get_legal_moves: 0.2 },
    }))
    serveExperiment({ agents: rows.map((row) => ({ ...agent, ...row.agent })) })
    serveResults({ leaderboard: rows, head_to_head: [] })
    open('')

    expect(Object.keys((await tableRows(HEATMAP))[0] ?? {})).toEqual([
      'Agent',
      'Play a move',
      'See the board',
      'List legal moves',
    ])
  })
})

describe('when no Agent had a Tool besides playing a move', () => {
  it('says so in the closed tile and its title, without a heatmap', async () => {
    offerTools(BARE, BARE)
    open('')

    const tile = await screen.findByRole('group', { name: 'Tool use' })
    expect(
      await within(tile).findByRole('link', { name: 'The agents could only play a move' }),
    ).toBeInTheDocument()
    expect(within(tile).getByText(/No other tool was offered/)).toBeInTheDocument()
    expect(within(tile).queryByRole('table')).not.toBeInTheDocument()
  })

  it('names the Tools a Model called without having them, opened, without a heatmap', async () => {
    offerTools(BARE, BARE)
    open('/tools')

    expect(await screen.findByText(/No other tool was offered/)).toBeInTheDocument()
    expect(screen.getByText('Called without being offered: See the board.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('still shows the routines', async () => {
    offerTools(BARE, BARE)
    open('/tools')

    expect(await routineOf(BLACK.model)).toHaveTextContent('PlayIn 100.0% of its turns (5 of 5)')
  })
})

describe('the usual routines', () => {
  it('tell each Agent’s most common one in words, with how often it happens', async () => {
    open('/tools')

    const white = await routineOf(WHITE.model)
    expect(white).toHaveTextContent('PlayIn 50.0% of its turns (3 of 6)')
    expect(await routineOf(BLACK.model)).toHaveTextContent('PlayIn 100.0% of its turns (5 of 5)')
    expect(
      within(within(white).getByRole('list', { name: `Other routines of ${WHITE.model}` }))
        .getAllByRole('listitem', { name: /^Other routine/ })
        .map((item) => item.textContent),
    ).toEqual([
      'See the boardthenPlay33.3% (2 of 6)',
      'Have a move rejected 2 timesthenPlay16.7% (1 of 6)',
    ])
  })

  /** Opens the routines of a BLACK that played ten Turns in these three ways. */
  async function openMixedRoutines(): Promise<HTMLElement> {
    serveBlackRow({
      turns: 10,
      tool_sequences: [
        { tools: ['get_square_info', 'try_move', 'try_move', 'submit_move'], turns: 6 },
        { tools: [], turns: 3 },
        { tools: ['submit_move', 'resign'], turns: 1 },
      ],
    })
    open('/tools')
    return routineOf(BLACK.model)
  }

  it('join repeated calls into one step with their number', async () => {
    const routine = await openMixedRoutines()

    expect(routine).toHaveTextContent('Check a squarethenTest a move 2 timesthenPlay')
    expect(routine).toHaveTextContent('In 60.0% of its turns (6 of 10)')
  })

  it('have words for a Turn without a tool call', async () => {
    expect(await openMixedRoutines()).toHaveTextContent('Answer without a tool call')
  })

  it('call an unknown Tool by its real name, after the move that was rejected', async () => {
    expect(await openMixedRoutines()).toHaveTextContent('Have a move rejectedthenCall resign')
  })
})
