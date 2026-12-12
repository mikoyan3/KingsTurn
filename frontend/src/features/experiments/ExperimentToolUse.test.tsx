import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import type { Experiment, ExperimentResults } from '@/features/experiments'
import { baseline } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { server } from '@/test/server.ts'
import { tableRows } from '@/test/tableRows.ts'

type Row = ExperimentResults['leaderboard'][number]

const HEATMAP = 'Tool calls per Turn'

// The default handlers (`@/test/server.ts`) serve `baselineResults` for `baseline`, whose Agents
// have the `observe` Tool set: play a move, see the board, list legal moves.
function open(path: '' | '/tools'): void {
  window.history.pushState({}, '', `/experiments/${baseline.id}${path}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
}

/** Gives the Agents, WHITE then BLACK, these Tool sets. */
function offer(white: string, black: string): void {
  const agents = baseline.agents.map((agent) => ({
    ...agent,
    harness_version: {
      ...agent.harness_version,
      tool_set: agent.id === WHITE.id ? white : black,
    },
  }))
  const experiment: Experiment = { ...baseline, agents }
  server.use(http.get('/api/experiments/:id', () => HttpResponse.json(experiment)))
}

/** Changes BLACK's results. */
function black(change: Partial<Row>): void {
  const leaderboard = baselineResults.leaderboard.map((row) =>
    row.agent.id === BLACK.id ? { ...row, ...change } : row,
  )
  server.use(
    http.get('/api/experiments/:id/results', () =>
      HttpResponse.json({ ...baselineResults, leaderboard }),
    ),
  )
}

const routineOf = (agent: string) => screen.findByRole('region', { name: agent })

describe('the heatmap of tool use', () => {
  it('shows the calls per Turn of every offered Tool by its plain name, unused ones too', async () => {
    open('/tools')

    expect(await tableRows(HEATMAP)).toEqual([
      {
        Agent: WHITE.model,
        'Play a move': '1.20',
        'See the board': '0.40',
        'List legal moves': '0.00',
        'All Tools': '1.60',
      },
      {
        Agent: BLACK.model,
        'Play a move': '1.00',
        'See the board': '0.00',
        'List legal moves': '0.00',
        'All Tools': '1.00',
      },
    ])
  })

  it('tells a Tool that was not offered from one that was not used', async () => {
    offer('observe', 'bare')
    open('/tools')

    const [, second] = await tableRows(HEATMAP)
    expect(second).toEqual({
      Agent: BLACK.model,
      'Play a move': '1.00',
      'See the board': 'not offered',
      'List legal moves': 'not offered',
      'All Tools': '1.00',
    })
  })

  it('keeps a Tool the Model called without having it, by its real name if unknown', async () => {
    black({ tool_calls_per_turn_by_tool: { submit_move: 1, resign: 0.2 } })
    open('/tools')

    const [first, second] = await tableRows(HEATMAP)
    expect(first?.resign).toBe('not offered')
    expect(second?.resign).toBe('0.20not offered')
  })

  it('does not round a rare call down to no call', async () => {
    black({ tool_calls_per_turn_by_tool: { submit_move: 1, get_board: 0.004 } })
    open('/tools')

    expect((await tableRows(HEATMAP))[1]?.['See the board']).toBe('<0.01')
  })

  it('shows a dash, not 0, for an Agent that has played no Turn', async () => {
    black({
      games: 0,
      turns: 0,
      tool_calls_per_turn: null,
      tool_calls_per_turn_by_tool: {},
      tool_sequences: [],
    })
    open('/tools')

    expect((await tableRows(HEATMAP))[1]).toEqual({
      Agent: BLACK.model,
      'Play a move': '—',
      'See the board': '—',
      'List legal moves': '—',
      'All Tools': '—',
    })
    expect(await routineOf(BLACK.model)).toHaveTextContent('No Turn played yet')
  })

  it('lists the Tools that were called when the offered ones cannot be read, and says so', async () => {
    server.use(http.get('/api/tool-sets', () => problem(500, 'internal_error', 'Unexpected')))
    open('/tools')

    const [, second] = await tableRows(HEATMAP)
    expect(Object.keys(second ?? {})).toEqual([
      'Agent',
      'Play a move',
      'See the board',
      'All Tools',
    ])
    expect(second?.['See the board']).toBe('0.00')
    expect(
      screen.getByText(/Tools that were offered but never called may be missing/),
    ).toBeVisible()
  })

  it('says that no Tool was called when there is none to list', async () => {
    server.use(http.get('/api/tool-sets', () => problem(500, 'internal_error', 'Unexpected')))
    const leaderboard = baselineResults.leaderboard.map((row) => ({
      ...row,
      tool_calls_per_turn: 0,
      tool_calls_per_turn_by_tool: {},
      tool_sequences: [{ tools: [], turns: row.turns }],
    }))
    server.use(
      http.get('/api/experiments/:id/results', () =>
        HttpResponse.json({ ...baselineResults, leaderboard }),
      ),
    )
    open('/tools')

    expect(await screen.findByText('No Agent called a Tool.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('is in the closed tile with the three most used Tools', async () => {
    server.use(
      http.get('/api/tool-sets', () =>
        HttpResponse.json([
          {
            name: 'observe',
            tools: [
              'submit_move',
              'get_board',
              'get_legal_moves',
              'get_move_history',
              'get_game_state',
              'try_move',
            ].map((name) => ({ name, description: name })),
          },
        ]),
      ),
    )
    black({ tool_calls_per_turn_by_tool: { submit_move: 1, try_move: 0.5, get_game_state: 0.3 } })
    open('')

    const tile = await screen.findByRole('group', { name: 'Tool use' })
    const heatmap = await within(tile).findByRole('table', { name: HEATMAP })
    expect(
      within(heatmap)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['Agent', 'Play a move', 'See the board', 'Test a move'])
    expect(within(tile).getByText('Calls per Turn, and 3 more Tools')).toBeInTheDocument()
  })
})

describe('the closed tile of more than four Agents', () => {
  it('chooses the Tools by the Agents it shows', async () => {
    const [first] = baselineResults.leaderboard
    const [agent] = baseline.agents
    if (!first || !agent) throw new Error('no fixture row')
    const rows = [1, 2, 3, 4, 5].map((n) => ({
      ...first,
      agent: {
        id: `00000000-0000-4000-8000-00000000090${String(n)}`,
        name: `Agent ${String(n)}`,
        model: `model-${String(n)}`,
      },
      tool_calls_per_turn_by_tool:
        n === 5
          ? { submit_move: 1, lookup_opening: 3 }
          : { submit_move: 1, get_board: 0.5, get_legal_moves: 0.2 },
    }))
    server.use(
      http.get('/api/experiments/:id', () =>
        HttpResponse.json({ ...baseline, agents: rows.map((row) => ({ ...agent, ...row.agent })) }),
      ),
      http.get('/api/experiments/:id/results', () =>
        HttpResponse.json({ ...baselineResults, leaderboard: rows, head_to_head: [] }),
      ),
    )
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
    offer('bare', 'bare')
    open('')

    const tile = await screen.findByRole('group', { name: 'Tool use' })
    expect(
      await within(tile).findByRole('link', { name: 'The Agents could only play a move' }),
    ).toBeInTheDocument()
    expect(within(tile).getByText(/No other Tool was offered/)).toBeInTheDocument()
    expect(within(tile).queryByRole('table')).not.toBeInTheDocument()
  })

  it('still shows the routines, and names the Tools a Model called without having them', async () => {
    offer('bare', 'bare')
    open('/tools')

    expect(await screen.findByText(/No other Tool was offered/)).toBeInTheDocument()
    expect(screen.getByText('Called without being offered: See the board.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(await routineOf(BLACK.model)).toHaveTextContent('Play')
  })
})

describe('the usual routines', () => {
  it('tell each Agent’s most common one in words, with how often it happens', async () => {
    open('/tools')

    const white = await routineOf(WHITE.model)
    expect(white).toHaveTextContent('PlayIn 50.0% of its Turns (3 of 6)')
    expect(
      within(white)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'See the board, then play33.3% (2 of 6)',
      'Have a move rejected 2 times, then play16.7% (1 of 6)',
    ])
  })

  it('join repeated calls, and have words for a Turn without a call and an unknown Tool', async () => {
    black({
      turns: 10,
      tool_sequences: [
        { tools: ['get_square_info', 'try_move', 'try_move', 'submit_move'], turns: 6 },
        { tools: [], turns: 3 },
        { tools: ['submit_move', 'resign'], turns: 1 },
      ],
    })
    open('/tools')

    const routine = await routineOf(BLACK.model)
    expect(routine).toHaveTextContent('Check a square, then test a move 2 times, then play')
    expect(routine).toHaveTextContent('In 60.0% of its Turns (6 of 10)')
    expect(routine).toHaveTextContent('Answer without a tool call')
    expect(routine).toHaveTextContent('Have a move rejected, then call resign')
  })
})
