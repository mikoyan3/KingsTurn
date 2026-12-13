import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import {
  compareExperiments,
  GPT_TOOLS,
  toolsTrial,
  toolsTrialResults,
} from '@/test/fixtures/compare.ts'
import { baseline, fresh } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { server } from '@/test/server.ts'

function open(path: string) {
  window.history.pushState({}, '', path)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

/** Serves `toolsTrial` beside the default Experiments, with its results. */
function serveTwoExperiments(): void {
  server.use(
    http.get('/api/experiments', () => HttpResponse.json(compareExperiments)),
    http.get(`/api/experiments/${toolsTrial.id}/results`, () =>
      HttpResponse.json(toolsTrialResults),
    ),
  )
}

/** The button that chooses the Agent called `name` in the Experiment called `experiment`. */
async function choice(experiment: string, name: string): Promise<HTMLElement> {
  const picker = await screen.findByRole('group', { name: 'Choose Agents' })
  return within(within(picker).getByRole('group', { name: experiment })).getByRole('button', {
    name,
  })
}

/** Each body row of the table called `name`: its header's text, then its cells' text. */
async function tableRows(name: string): Promise<string[][]> {
  const table = await screen.findByRole('table', { name })
  return within(table)
    .getAllByRole('rowheader')
    .map((header) => {
      const row = header.closest('tr')
      if (row === null) throw new Error(`A row header outside a row in ${name}`)
      return [header, ...within(row).getAllByRole('cell')].map((cell) => cell.textContent)
    })
}

describe('Compare', () => {
  it('says how to get results when no Experiment has a finished Game', async () => {
    server.use(http.get('/api/experiments', () => HttpResponse.json([fresh])))
    open('/compare')

    const empty = await screen.findByRole('region', { name: 'No results yet' })
    expect(empty).toHaveTextContent(/play its Games/)
    expect(within(empty).getByRole('link', { name: 'New Experiment' })).toHaveAttribute(
      'href',
      '/experiments/new',
    )
  })

  it('keeps the chosen Agents in the address, so a reload shows them again', async () => {
    serveTwoExperiments()
    const user = userEvent.setup()
    const { unmount } = open('/compare')

    await user.click(await choice('Baseline', 'gpt-test · baseline v1'))
    await user.click(await choice('Tools trial', 'gpt-test · tools v2'))
    const address = window.location.pathname + window.location.search
    unmount()
    open(address)

    const pressed = async (experiment: string, name: string) =>
      (await choice(experiment, name)).getAttribute('aria-pressed')
    expect(await pressed('Baseline', 'gpt-test · baseline v1')).toBe('true')
    expect(await pressed('Tools trial', 'gpt-test · tools v2')).toBe('true')
    expect(await pressed('Tools trial', 'claude-test · baseline v1')).toBe('false')
    const setup = await screen.findByRole('table', { name: 'What differs' })
    const headers = within(setup)
      .getAllByRole('columnheader')
      .map((header) => header.textContent)
    expect(headers).toEqual([
      'Setting',
      'gpt-test · baseline v1in Baseline',
      'gpt-test · tools v2in Tools trial',
    ])
  })

  it('explains that one Agent is not enough to compare', async () => {
    serveTwoExperiments()
    const user = userEvent.setup()
    open('/compare')

    await user.click(await choice('Tools trial', 'gpt-test · tools v2'))

    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'Choose at least one more Agent to compare.',
    )
    expect(screen.queryByRole('table', { name: 'What differs' })).not.toBeInTheDocument()
  })

  it('explains that a fifth Agent cannot be added, and keeps the four', async () => {
    const played = { ...fresh, games: { ...fresh.games, finished: 1 } }
    server.use(
      http.get('/api/experiments', () =>
        HttpResponse.json([...compareExperiments.filter(({ id }) => id !== fresh.id), played]),
      ),
      http.get(`/api/experiments/${toolsTrial.id}/results`, () =>
        HttpResponse.json(toolsTrialResults),
      ),
    )
    const user = userEvent.setup()
    open('/compare')
    for (const [experiment, name] of [
      ['Baseline', 'gpt-test · baseline v1'],
      ['Baseline', 'claude-test · baseline v1'],
      ['Tools trial', 'gpt-test · tools v2'],
      ['Tools trial', 'claude-test · baseline v1'],
    ] as const) {
      await user.click(await choice(experiment, name))
    }

    await user.click(await choice(fresh.name, 'gpt-test · baseline v1'))

    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'You can compare at most 4 Agents. Remove one before you add another.',
    )
    expect(await choice(fresh.name, 'gpt-test · baseline v1')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    const setup = screen.getByRole('table', { name: 'What differs' })
    expect(within(setup).getAllByRole('columnheader')).toHaveLength(5)
  })

  it('says so when the address names an Agent it cannot find, and compares the rest', async () => {
    serveTwoExperiments()
    const unknown = `${baseline.id}.00000000-0000-4000-8000-00000000dead`
    open(
      `/compare?agent=${baseline.id}.${WHITE.id}&agent=${unknown}&agent=${toolsTrial.id}.${GPT_TOOLS.id}`,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The address names 1 Agent that is in no Experiment with results, so it is left out.',
    )
    const setup = screen.getByRole('table', { name: 'What differs' })
    expect(within(setup).getAllByRole('columnheader')).toHaveLength(3)
  })

  it('states how many settings differ and marks their rows in words', async () => {
    serveTwoExperiments()
    open(`/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${GPT_TOOLS.id}`)

    const setup = await screen.findByRole('table', { name: 'What differs' })
    expect(screen.getByRole('heading', { name: '4 settings differ' })).toBeInTheDocument()
    const differing = within(setup)
      .getAllByRole('rowheader')
      .filter((header) => header.textContent.endsWith('differs'))
      .map((header) => header.textContent.replace(/, differs$/, ''))
    expect(differing).toEqual(['System prompt', 'Tools', 'Asked to explain', 'Temperature'])
  })

  it('names a differing row for a screen reader with a pause before "differs"', async () => {
    serveTwoExperiments()
    open(`/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${GPT_TOOLS.id}`)

    const setup = await screen.findByRole('table', { name: 'What differs' })

    expect(within(setup).getByRole('rowheader', { name: 'Tools, differs' })).toBeInTheDocument()
  })

  it('shows each prompt in full and marks the lines the others lack', async () => {
    serveTwoExperiments()
    open(`/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${GPT_TOOLS.id}`)

    const setup = await screen.findByRole('table', { name: 'What differs' })
    const row = within(setup)
      .getByRole('rowheader', { name: /^System prompt/ })
      .closest('tr')
    if (row === null) throw new Error('No System prompt row')
    const [baselinePrompt, toolsPrompt] = within(row).getAllByRole('cell')
    expect(baselinePrompt).toHaveTextContent(/^You are playing chess\.$/)
    expect(toolsPrompt).toHaveTextContent(
      /^You are playing chess\.\s*≠ Differs: Test a move before you play it\.$/,
    )
  })

  it('lists every Tool by name, so two custom choices can be told apart', async () => {
    serveTwoExperiments()
    open(`/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${GPT_TOOLS.id}`)

    const setup = await screen.findByRole('table', { name: 'What differs' })
    const row = within(setup)
      .getByRole('rowheader', { name: /^Tools/ })
      .closest('tr')
    if (row === null) throw new Error('No Tools row')
    const tools = within(row)
      .getAllByRole('list')
      .map((list) =>
        within(list)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      )
    expect(tools).toEqual([
      ['Play a move', 'See the board', 'List legal moves'],
      ['Play a move', 'See the board', 'Test a move'],
    ])
  })

  it('sets how they played side by side, without a Rating', async () => {
    serveTwoExperiments()
    open(`/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${GPT_TOOLS.id}`)

    expect(await tableRows('How they played')).toEqual([
      ['Finished Games', '3', '6'],
      ['Accuracy', '72.5', '80.0'],
      ['Best or great moves', '50.0%', '40.0%'],
      ['Illegal move attempts per 100 Turns', '83.3', '2.5'],
      ['Model time per Turn', '8 ms', '2.4 s'],
      ['Cost per Move', '$0.0001', '— price not known'],
    ])
    expect(screen.queryByText(/rating/i)).not.toBeInTheDocument()
  })

  it('shows numbers not yet judged as missing, not as zero', async () => {
    const [toolsRow, ...rest] = toolsTrialResults.leaderboard
    if (!toolsRow) throw new Error('toolsTrialResults has rows')
    const unjudged = {
      ...toolsRow,
      accuracy: null,
      move_classes: { blunder: 0, mistake: 0, inaccuracy: 0, good: 0, best: 0, great: 0 },
    }
    server.use(
      http.get('/api/experiments', () => HttpResponse.json(compareExperiments)),
      http.get(`/api/experiments/${toolsTrial.id}/results`, () =>
        HttpResponse.json({
          ...toolsTrialResults,
          leaderboard: [unjudged, ...rest],
          games_awaiting_evaluation: 6,
        }),
      ),
    )
    open(`/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${GPT_TOOLS.id}`)

    const rows = await tableRows('How they played')
    expect(rows.slice(1, 3)).toEqual([
      ['Accuracy', '72.5', '— not judged yet'],
      ['Best or great moves', '50.0%', '— not judged yet'],
    ])
  })

  it('warns when an Agent has finished fewer than 5 Games', async () => {
    serveTwoExperiments()
    open(`/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${GPT_TOOLS.id}`)

    const warnings = await screen.findByRole('list', { name: 'Read with care' })
    expect(
      within(warnings)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'gpt-test · baseline v1 in Baseline has finished only 3 Games, so its numbers can still change a lot.',
    ])
  })

  it('warns when the Agents faced different opponents', async () => {
    serveTwoExperiments()
    open(`/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${BLACK.id}`)

    const warnings = await screen.findByRole('list', { name: 'Read with care' })
    expect(within(warnings).getAllByRole('listitem').at(-1)).toHaveTextContent(
      'They faced different opponents, so a gap between them can come from the opponents rather than from the Agents.',
    )
  })

  it('keeps the title neutral when the Agents faced different opponents', async () => {
    serveTwoExperiments()
    open(`/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${BLACK.id}`)

    await screen.findByRole('list', { name: 'Read with care' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Compare$/)
  })

  it('does not call two Agents that played each other opponents of different Agents', async () => {
    serveTwoExperiments()
    open(`/compare?agent=${toolsTrial.id}.${GPT_TOOLS.id}&agent=${toolsTrial.id}.${BLACK.id}`)

    await screen.findByRole('table', { name: 'How they played' })
    expect(screen.queryByRole('list', { name: 'Read with care' })).not.toBeInTheDocument()
  })

  it('titles the page with who plays more accurately, from 5 finished Games on', async () => {
    serveTwoExperiments()
    open(`/compare?agent=${toolsTrial.id}.${GPT_TOOLS.id}&agent=${toolsTrial.id}.${BLACK.id}`)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'gpt-test plays more accurately' }),
    ).toBeInTheDocument()
  })

  it('says "so far" in the title while an Agent has fewer than 5 finished Games', async () => {
    serveTwoExperiments()
    open(`/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${GPT_TOOLS.id}`)

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'gpt-test · tools v2 plays more accurately so far',
      }),
    ).toBeInTheDocument()
  })

  it('keeps the title neutral while an Accuracy is missing', async () => {
    serveTwoExperiments()
    server.use(
      http.get(`/api/experiments/${toolsTrial.id}/results`, () =>
        HttpResponse.json({
          ...toolsTrialResults,
          leaderboard: toolsTrialResults.leaderboard.map((row) => ({ ...row, accuracy: null })),
        }),
      ),
    )
    open(`/compare?agent=${toolsTrial.id}.${GPT_TOOLS.id}&agent=${toolsTrial.id}.${BLACK.id}`)

    await screen.findByRole('table', { name: 'How they played' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Compare$/)
  })

  it('compares the first four when the address names more, and says so', async () => {
    const played = { ...fresh, games: { ...fresh.games, finished: 1 } }
    server.use(
      http.get('/api/experiments', () =>
        HttpResponse.json([...compareExperiments.filter(({ id }) => id !== fresh.id), played]),
      ),
      http.get(`/api/experiments/${toolsTrial.id}/results`, () =>
        HttpResponse.json(toolsTrialResults),
      ),
    )
    const keys = [
      `${baseline.id}.${WHITE.id}`,
      `${baseline.id}.${BLACK.id}`,
      `${toolsTrial.id}.${GPT_TOOLS.id}`,
      `${toolsTrial.id}.${BLACK.id}`,
      `${fresh.id}.${WHITE.id}`,
    ]
    open(`/compare?${keys.map((key) => `agent=${key}`).join('&')}`)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The address names 5 Agents; only the first 4 are compared.',
    )
    expect(await choice(fresh.name, 'gpt-test · baseline v1')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    const setup = screen.getByRole('table', { name: 'What differs' })
    expect(within(setup).getAllByRole('columnheader')).toHaveLength(5)
  })
})
