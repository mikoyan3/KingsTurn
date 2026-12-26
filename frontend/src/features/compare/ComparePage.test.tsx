import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it, vi } from 'vitest'
import type { Experiment } from '@/features/experiments'
import {
  compareExperiments,
  GPT_TOOLS,
  toolsTrial,
  toolsTrialResults,
} from '@/test/fixtures/compare.ts'
import { baseline, fresh } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { nth } from '@/shared/lib/nth.ts'
import { server } from '@/test/server.ts'
import { openAt } from '@/test/openAt.tsx'

// Longer than a test file should be (GEN-11): every test drives the one Compare screen, through the
// same page readers below.

/** Serves `toolsTrial` beside the default Experiments, with its results. */
function serveTwoExperiments(): void {
  server.use(
    http.get('/api/experiments', () => HttpResponse.json(compareExperiments)),
    http.get(`/api/experiments/${toolsTrial.id}/results`, () =>
      HttpResponse.json(toolsTrialResults),
    ),
  )
}

/** Serves the Experiments with `changed` in place of the one with its id, and `toolsTrial`'s results. */
function serveExperimentsWith(changed: Experiment): void {
  server.use(
    http.get('/api/experiments', () =>
      HttpResponse.json([...compareExperiments.filter(({ id }) => id !== changed.id), changed]),
    ),
    http.get(`/api/experiments/${toolsTrial.id}/results`, () =>
      HttpResponse.json(toolsTrialResults),
    ),
  )
}

/** `toolsTrial` with `GPT_TOOLS`'s Harness version changed by `change`. */
function withGptToolsHarness(
  change: Partial<(typeof toolsTrial)['agents'][number]['harness_version']>,
): typeof toolsTrial {
  return {
    ...toolsTrial,
    agents: toolsTrial.agents.map((agent) =>
      agent.id === GPT_TOOLS.id
        ? { ...agent, harness_version: { ...agent.harness_version, ...change } }
        : agent,
    ),
  }
}

/** The address that compares baseline's GPT with Tools trial's. */
const TWO = `/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${GPT_TOOLS.id}`
/** Two Agents of Tools trial, which played each other. */
const EACH_OTHER = `/compare?agent=${toolsTrial.id}.${GPT_TOOLS.id}&agent=${toolsTrial.id}.${BLACK.id}`
/** Two choices that faced different opponents. */
const OTHER_OPPONENTS = `/compare?agent=${baseline.id}.${WHITE.id}&agent=${toolsTrial.id}.${BLACK.id}`
/** `fresh` once it has a finished game, so its Agents can be chosen. */
const PLAYED_FRESH = { ...fresh, games: { ...fresh.games, finished: 1 } }

const CHOOSE = 'Choose 2 to 4, from any experiment.'

/** The text of what labels `element` through `aria-labelledby`. */
function labelOf(element: HTMLElement): string {
  const id = element.getAttribute('aria-labelledby')
  return (id === null ? null : document.getElementById(id)?.textContent) ?? ''
}

/** The groups of choices, by name, in the page's order. */
async function choiceGroups(): Promise<string[]> {
  const picker = await screen.findByRole('group', { name: CHOOSE })
  return within(picker).getAllByRole('group').map(labelOf)
}

/** The button that chooses the Agent called `name` in the Experiment called `experiment`. */
async function choice(experiment: string, name: string): Promise<HTMLElement> {
  const picker = await screen.findByRole('group', { name: CHOOSE })
  return within(within(picker).getByRole('group', { name: experiment })).getByRole('button', {
    name,
  })
}

/** The status lines that say exactly `words`: a toast or the page's own. */
function statuses(words: string): HTMLElement[] {
  return screen.getAllByRole('status').filter((status) => status.textContent === words)
}

/** Under each measure of "How they played": its name, then each choice's line. */
async function measures(): Promise<string[][]> {
  const pane = await screen.findByRole('region', { name: 'How they played' })
  return within(pane)
    .getAllByRole('list')
    .map((list) => [
      labelOf(list),
      ...within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ])
}

/** The cells of the row of "What differs" whose header matches `name`. */
async function settingCells(name: RegExp): Promise<HTMLElement[]> {
  const setup = await screen.findByRole('table', { name: 'What differs' })
  const row = within(setup).getByRole('rowheader', { name }).closest('tr')
  if (row === null) throw new Error(`No row ${name.source}`)
  return within(row).getAllByRole('cell')
}

/** The names of the rows of "What differs", without the ", differs" a differing one adds. */
async function settingRows(): Promise<string[]> {
  const setup = await screen.findByRole('table', { name: 'What differs' })
  return within(setup)
    .getAllByRole('rowheader')
    .map((header) => header.textContent.replace(/, differs$/, ''))
}

/** The names of the rows of "What differs" that are marked as differing. */
async function differingRows(): Promise<string[]> {
  const setup = await screen.findByRole('table', { name: 'What differs' })
  return within(setup)
    .getAllByRole('rowheader')
    .filter((header) => header.textContent.endsWith(', differs'))
    .map((header) => header.textContent.replace(/, differs$/, ''))
}

describe('Compare', () => {
  it('says how to get results when no experiment has a finished game', async () => {
    server.use(http.get('/api/experiments', () => HttpResponse.json([fresh])))
    openAt('/compare')

    const empty = await screen.findByRole('region', { name: 'No results yet' })
    expect(empty).toHaveTextContent(/play its games/)
    expect(within(empty).getByRole('link', { name: 'New experiment' })).toHaveAttribute(
      'href',
      '/experiments/new',
    )
  })

  it('groups the choices under each experiment, newest first, as short name and setup', async () => {
    serveTwoExperiments()
    openAt('/compare')

    expect(await choiceGroups()).toEqual(['Tools trial', 'Baseline'])
    const toolsTrialChoices = within(
      screen.getByRole('group', { name: 'Tools trial' }),
    ).getAllByRole('button')
    expect(toolsTrialChoices.map((button) => button.textContent)).toEqual([
      'gpt-test, tools v2',
      'claude-test, baseline v1',
    ])
  })

  it('keeps the chosen agents in the address, so a reload shows them again', async () => {
    serveTwoExperiments()
    const user = userEvent.setup()
    const { unmount } = openAt('/compare')

    await user.click(await choice('Baseline', 'gpt-test, baseline v1'))
    await user.click(await choice('Tools trial', 'gpt-test, tools v2'))
    const address = window.location.pathname + window.location.search
    unmount()
    openAt(address)

    const pressed = async (experiment: string, name: string) =>
      (await choice(experiment, name)).getAttribute('aria-pressed')
    expect(await pressed('Baseline', 'gpt-test, baseline v1')).toBe('true')
    expect(await pressed('Tools trial', 'gpt-test, tools v2')).toBe('true')
    expect(await pressed('Tools trial', 'claude-test, baseline v1')).toBe('false')
    const setup = await screen.findByRole('table', { name: 'What differs' })
    const headers = within(setup)
      .getAllByRole('columnheader')
      .map((header) => header.textContent)
    expect(headers).toEqual(['Setting', 'gpt-test, baseline v1', 'gpt-test, tools v2'])
  })

  it('explains that one choice is not enough to compare', async () => {
    serveTwoExperiments()
    const user = userEvent.setup()
    openAt('/compare')

    await user.click(await choice('Tools trial', 'gpt-test, tools v2'))

    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'Choose at least one more to compare.',
    )
    expect(screen.queryByRole('table', { name: 'What differs' })).not.toBeInTheDocument()
  })

  it('says so in a sentence when the page opens with fewer than two', async () => {
    serveTwoExperiments()
    openAt(`/compare?agent=${toolsTrial.id}.${GPT_TOOLS.id}`)

    await screen.findByRole('group', { name: CHOOSE })
    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'Choose at least one more to compare.',
    )
  })

  it('refuses to remove the second-to-last choice with a toast, and keeps both', async () => {
    serveTwoExperiments()
    const user = userEvent.setup()
    openAt(TWO)

    await user.click(await choice('Tools trial', 'gpt-test, tools v2'))

    expect(statuses('Keep at least 2 to compare')).toHaveLength(1)
    expect(await choice('Tools trial', 'gpt-test, tools v2')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('table', { name: 'What differs' })).toBeInTheDocument()
  })

  it('explains that a fifth choice cannot be added, and keeps the four', async () => {
    serveExperimentsWith(PLAYED_FRESH)
    const user = userEvent.setup()
    openAt('/compare')
    for (const [experiment, name] of [
      ['Baseline', 'gpt-test, baseline v1'],
      ['Baseline', 'claude-test, baseline v1'],
      ['Tools trial', 'gpt-test, tools v2'],
      ['Tools trial', 'claude-test, baseline v1'],
    ] as const) {
      await user.click(await choice(experiment, name))
    }

    await user.click(await choice(fresh.name, 'gpt-test, baseline v1'))

    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'You can compare at most 4. Remove one before you add another.',
    )
    expect(await choice(fresh.name, 'gpt-test, baseline v1')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    const setup = screen.getByRole('table', { name: 'What differs' })
    expect(within(setup).getAllByRole('columnheader')).toHaveLength(5)
  })

  it('names a choice with its experiment where two would otherwise read the same', async () => {
    serveTwoExperiments()
    openAt(`/compare?agent=${baseline.id}.${BLACK.id}&agent=${toolsTrial.id}.${BLACK.id}`)

    const setup = await screen.findByRole('table', { name: 'What differs' })
    expect(
      within(setup)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual([
      'Setting',
      'claude-test, baseline v1 in Baseline',
      'claude-test, baseline v1 in Tools trial',
    ])
  })

  it('says so when the address names an agent it cannot find, and compares the rest', async () => {
    serveTwoExperiments()
    const unknown = `${baseline.id}.00000000-0000-4000-8000-00000000dead`
    openAt(
      `/compare?agent=${baseline.id}.${WHITE.id}&agent=${unknown}&agent=${toolsTrial.id}.${GPT_TOOLS.id}`,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The address names 1 agent that is in no experiment with results, so it is left out.',
    )
    const setup = screen.getByRole('table', { name: 'What differs' })
    expect(within(setup).getAllByRole('columnheader')).toHaveLength(3)
  })

  it('shows the five plain rows and counts the things that differ', async () => {
    serveTwoExperiments()
    openAt(TWO)

    expect(await settingRows()).toEqual([
      'Model',
      'Tools',
      'Asked to explain',
      'Randomness',
      'Prompt',
    ])
    expect(screen.getByRole('heading', { name: '4 things differ' })).toBeInTheDocument()
    expect(await differingRows()).toEqual(['Tools', 'Asked to explain', 'Randomness', 'Prompt'])
  })

  it('names a differing row for a screen reader with a pause before "differs"', async () => {
    serveTwoExperiments()
    openAt(TWO)

    const setup = await screen.findByRole('table', { name: 'What differs' })

    expect(within(setup).getByRole('rowheader', { name: 'Tools, differs' })).toBeInTheDocument()
  })

  it('says the Tools in one phrase, with the full list in a tooltip', async () => {
    serveTwoExperiments()
    const user = userEvent.setup()
    openAt(TWO)

    const cells = await settingCells(/^Tools/)
    expect(cells.map((cell) => cell.textContent)).toEqual([
      '3 of 9, including see the board and list legal moves',
      '3 of 9, including see the board and test a move',
    ])
    await user.hover(within(nth(cells, 1)).getByRole('button'))
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      /^Tools: Play a move, See the board, Test a move\. A custom choice\.$/,
    )
  })

  it('names the preset of a setup whose Tools are one', async () => {
    serveTwoExperiments()
    const user = userEvent.setup()
    openAt(TWO)

    const baselineTools = nth(await settingCells(/^Tools/), 0)
    await user.hover(within(baselineTools).getByRole('button'))
    expect(screen.getByRole('tooltip')).toHaveTextContent(/The preset observe\.$/)
  })

  it('says "Play a move only" for a setup with no other Tool', async () => {
    serveExperimentsWith(withGptToolsHarness({ tools: ['submit_move'], tool_set: 'bare' }))
    openAt(TWO)

    const [, toolsCell] = await settingCells(/^Tools/)
    expect(toolsCell).toHaveTextContent(/^Play a move only$/)
  })

  it('shows the prompt in full and marks the lines the others lack', async () => {
    serveTwoExperiments()
    openAt(TWO)

    const [baselinePrompt, toolsPrompt] = await settingCells(/^Prompt/)
    expect(baselinePrompt).toHaveTextContent(/^You are playing chess\.$/)
    expect(toolsPrompt).toHaveTextContent(
      /^You are playing chess\.\s*≠ Differs: Test a move before you play it\.$/,
    )
  })

  it('says how many technical settings differ in words that agree with the number', async () => {
    serveExperimentsWith(
      withGptToolsHarness({ turn_message_template: 'FEN: {fen}', reasoning_effort: 'low' }),
    )
    openAt(TWO)

    expect(
      await screen.findByRole('button', { name: 'Technical details, 2 differ' }),
    ).toBeInTheDocument()
  })

  it('keeps the other settings under a closed "Technical details" and counts them', async () => {
    serveExperimentsWith(withGptToolsHarness({ turn_message_template: 'FEN: {fen}' }))
    const user = userEvent.setup()
    openAt(TWO)

    expect(await screen.findByRole('heading', { name: '5 things differ' })).toBeInTheDocument()
    const details = screen.getByRole('button', { name: 'Technical details, 1 differs' })
    expect(details).toHaveAttribute('aria-expanded', 'false')
    expect(await settingRows()).toHaveLength(5)

    await user.click(details)

    expect(details).toHaveAttribute('aria-expanded', 'true')
    expect((await settingRows()).slice(5)).toEqual([
      'Turn message',
      'Reminder when no tool is called',
      'Tool-call protocol',
      'Reasoning effort',
      'Model calls per turn',
      'Output tokens per model call',
      'Illegal move attempts allowed',
      'Malformed tool calls allowed',
      'Note characters',
      'Opening suite',
    ])
    expect(await differingRows()).toEqual([
      'Tools',
      'Asked to explain',
      'Randomness',
      'Prompt',
      'Turn message',
    ])
  })

  it('shows how they played as bars, measure by measure, without a rating', async () => {
    serveTwoExperiments()
    openAt(TWO)

    expect(await measures()).toEqual([
      ['Finished games', 'gpt-test, baseline v1: 3', 'gpt-test, tools v2: 6'],
      ['Accuracy', 'gpt-test, baseline v1: 72.5', 'gpt-test, tools v2: 80.0'],
      ['Best or great moves', 'gpt-test, baseline v1: 50.0%', 'gpt-test, tools v2: 40.0%'],
      [
        'Illegal moves tried, per 100 turns',
        'gpt-test, baseline v1: 83.3',
        'gpt-test, tools v2: 2.5',
      ],
      ['Average time per move', 'gpt-test, baseline v1: 8 ms', 'gpt-test, tools v2: 2.4 s'],
      ['Cost per move', 'gpt-test, baseline v1: $0.0001', 'gpt-test, tools v2: — price not known'],
    ])
    expect(screen.queryByText(/rating/i)).not.toBeInTheDocument()
  })

  it('shows a time that rounds to a whole second in seconds', async () => {
    serveTwoExperiments()
    server.use(
      http.get(`/api/experiments/${toolsTrial.id}/results`, () =>
        HttpResponse.json({
          ...toolsTrialResults,
          leaderboard: toolsTrialResults.leaderboard.map((row) => ({
            ...row,
            latency_per_turn_ms: 999.5,
          })),
        }),
      ),
    )
    openAt(TWO)

    const times = (await measures()).find(([label]) => label === 'Average time per move')
    expect(times).toContain('gpt-test, tools v2: 1.0 s')
  })

  it('names the exact term where a plain word replaces it', async () => {
    serveTwoExperiments()
    const user = userEvent.setup()
    openAt(TWO)

    const pane = await screen.findByRole('region', { name: 'How they played' })
    await user.hover(within(pane).getByRole('button', { name: 'Illegal moves tried' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Illegal move attempt.')
  })

  it('shows numbers not yet judged as missing, not as zero', async () => {
    const rest = toolsTrialResults.leaderboard.slice(1)
    const unjudged = {
      ...nth(toolsTrialResults.leaderboard, 0),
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
    openAt(TWO)

    const rows = await measures()
    expect(rows.slice(1, 3)).toEqual([
      ['Accuracy', 'gpt-test, baseline v1: 72.5', 'gpt-test, tools v2: — not judged yet'],
      [
        'Best or great moves',
        'gpt-test, baseline v1: 50.0%',
        'gpt-test, tools v2: — not judged yet',
      ],
    ])
  })

  it('warns under the table when a choice has played fewer than 5 games', async () => {
    serveTwoExperiments()
    openAt(TWO)

    const pane = await screen.findByRole('region', { name: '4 things differ' })
    expect(await within(pane).findByRole('note')).toHaveTextContent(
      /^gpt-test, baseline v1 has played only 3 games\.$/,
    )
  })

  it('warns when the choices faced different opponents', async () => {
    serveTwoExperiments()
    openAt(OTHER_OPPONENTS)

    expect(await screen.findByRole('note')).toHaveTextContent(
      /These setups faced different opponents, so treat small gaps with care\.$/,
    )
  })

  it('keeps the title neutral when the choices faced different opponents', async () => {
    serveTwoExperiments()
    openAt(OTHER_OPPONENTS)

    await screen.findByRole('note')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Compare$/)
  })

  it('does not warn about opponents for two agents that played each other', async () => {
    serveTwoExperiments()
    openAt(EACH_OTHER)

    await screen.findByRole('region', { name: 'How they played' })
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('titles the page with who plays more accurately, from 5 finished games on', async () => {
    serveTwoExperiments()
    openAt(EACH_OTHER)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'gpt-test plays more accurately' }),
    ).toBeInTheDocument()
  })

  it('says "so far" in the title while a choice has fewer than 5 finished games', async () => {
    serveTwoExperiments()
    openAt(TWO)

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'gpt-test, tools v2 plays more accurately so far',
      }),
    ).toBeInTheDocument()
  })

  it('keeps the title neutral while an accuracy is missing', async () => {
    serveTwoExperiments()
    server.use(
      http.get(`/api/experiments/${toolsTrial.id}/results`, () =>
        HttpResponse.json({
          ...toolsTrialResults,
          leaderboard: toolsTrialResults.leaderboard.map((row) => ({ ...row, accuracy: null })),
        }),
      ),
    )
    openAt(EACH_OTHER)

    await screen.findByRole('region', { name: 'How they played' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Compare$/)
  })

  it.each([
    ['results', '/api/experiments/:id/results', ['experiments', toolsTrial.id, 'results']],
    ['experiments', '/api/experiments', ['experiments']],
  ])('keeps the comparison when a later read of the %s fails', async (_what, path, queryKey) => {
    serveTwoExperiments()
    const { queryClient } = openAt(EACH_OTHER)
    await screen.findByRole('region', { name: 'How they played' })
    server.use(http.get(path, () => problem(500, 'internal_error', 'Unexpected error')))

    await act(() => queryClient.refetchQueries({ queryKey }))

    expect(queryClient.getQueryCache().find({ queryKey, exact: false })?.state.status).toBe('error')
    expect(screen.getByRole('region', { name: 'How they played' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the comparison when the results cannot be read after another game has finished', async () => {
    serveTwoExperiments()
    const { queryClient } = openAt(EACH_OTHER)
    await screen.findByRole('region', { name: 'How they played' })
    serveExperimentsWith({
      ...toolsTrial,
      games: { ...toolsTrial.games, finished: toolsTrial.games.finished + 1 },
    })
    let reads = 0
    server.use(
      http.get('/api/experiments/:id/results', () => {
        reads += 1
        return problem(500, 'internal_error', 'Unexpected error')
      }),
    )

    await act(() => queryClient.refetchQueries({ queryKey: ['experiments'], exact: true }))
    await vi.waitFor(() => {
      expect(reads).toBe(1)
      expect(queryClient.isFetching()).toBe(0)
    })

    expect(screen.getByRole('region', { name: 'How they played' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('compares the first four when the address names more, and says so', async () => {
    serveExperimentsWith(PLAYED_FRESH)
    const keys = [
      `${baseline.id}.${WHITE.id}`,
      `${baseline.id}.${BLACK.id}`,
      `${toolsTrial.id}.${GPT_TOOLS.id}`,
      `${toolsTrial.id}.${BLACK.id}`,
      `${fresh.id}.${WHITE.id}`,
    ]
    openAt(`/compare?${keys.map((key) => `agent=${key}`).join('&')}`)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The address names 5 agents; only the first 4 are compared.',
    )
    expect(await choice(fresh.name, 'gpt-test, baseline v1')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    const setup = screen.getByRole('table', { name: 'What differs' })
    expect(within(setup).getAllByRole('columnheader')).toHaveLength(5)
  })
})
