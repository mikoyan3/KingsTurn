import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { beforeEach, describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { LLAMA, MINI_V1, MINI_V2, OSS, ranked, rankedResults } from '@/test/fixtures/ranking.ts'
import { nth } from '@/test/nth.ts'
import { server } from '@/test/server.ts'

const OVERVIEW = `/experiments/${ranked.id}`

beforeEach(() => {
  server.use(
    http.get('/api/experiments/:id', () => HttpResponse.json(ranked)),
    http.get('/api/experiments/:id/results', () => HttpResponse.json(rankedResults)),
  )
})

async function openRanking(): Promise<HTMLElement> {
  window.history.pushState({}, '', OVERVIEW)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<App queryClient={queryClient} />)
  return screen.findByRole('region', { name: 'Scoreboard' })
}

/** The row of `agent`, a button that chooses it. */
function row({ model_display_name, harness_version }: typeof LLAMA): HTMLElement {
  return within(screen.getByRole('list', { name: 'Agents by Rating' })).getByRole('button', {
    name: new RegExp(`${String(model_display_name)}.* ${harness_version.name} `),
  })
}

function headToHead(): HTMLElement {
  return screen.getByRole('group', { name: 'Head to head' })
}

describe('the scoreboard of three or more Agents', () => {
  it('ranks them by Rating, each with its setup, record, interval and provisional mark', async () => {
    const scoreboard = await openRanking()

    const rows = within(within(scoreboard).getByRole('list', { name: 'Agents by Rating' }))
      .getAllByRole('button')
      .map((button) => button.textContent.replace(/\s+/g, ' ').trim())
    expect(rows).toEqual([
      '1 Llama 3.3 v1 wins, draws, losses: 7–2–1 Rating: 1640 (1560–1731)',
      '2 GPT-4.1 mini v2 wins, draws, losses: 4–1–3 Rating: 1520 (1440–1601) provisional',
      '3 GPT-4.1 mini v1 wins, draws, losses: 2–1–5 Rating: 1430 (1350–1512) provisional',
      '4 GPT-OSS 120B v1 wins, draws, losses: 0–0–4 Rating: 1409 (1290–1500) provisional',
    ])
  })

  it('gives Agents whose Ratings are shown as equal the same rank', async () => {
    const [first, second, ...rest] = rankedResults.leaderboard
    if (!first || !second) throw new Error('no fixture rows')
    const level = { ...second, rating: { ...second.rating, rating: 1639.6 } }
    server.use(
      http.get('/api/experiments/:id/results', () =>
        HttpResponse.json({ ...rankedResults, leaderboard: [first, level, ...rest] }),
      ),
    )
    const scoreboard = await openRanking()

    const ranks = within(scoreboard)
      .getAllByRole('button')
      .map((button) => button.textContent.trim().charAt(0))
    expect(ranks).toEqual(['1', '1', '3', '4'])
  })

  it('lists an Agent without a finished Game last, with no place and no Rating', async () => {
    const [first, second, ...rest] = rankedResults.leaderboard
    if (!first || !second) throw new Error('no fixture rows')
    const unplayed = { ...second, games: 0, wins: 0, draws: 0, losses: 0, score: 0 }
    server.use(
      http.get('/api/experiments/:id/results', () =>
        HttpResponse.json({ ...rankedResults, leaderboard: [first, unplayed, ...rest] }),
      ),
    )
    const scoreboard = await openRanking()

    const rows = within(scoreboard)
      .getAllByRole('button')
      .map((button) => button.textContent.replace(/\s+/g, ' ').trim())
    expect(rows.map((text) => text.charAt(0))).toEqual(['1', '2', '3', '–'])
    expect(rows.at(-1)).toBe('– GPT-4.1 mini v2 wins, draws, losses: 0–0–0 No Rating yet')
  })

  it('shows the record and the bar of two chosen Agents, the higher ranked first', async () => {
    await openRanking()
    expect(headToHead()).toHaveTextContent('Choose two Agents to see their Games')

    await userEvent.click(row(MINI_V1))
    expect(headToHead()).toHaveTextContent('Choose an opponent for GPT-4.1 mini · v1')
    await userEvent.click(row(LLAMA))

    expect(row(LLAMA)).toHaveAttribute('aria-pressed', 'true')
    expect(row(MINI_V1)).toHaveAttribute('aria-pressed', 'true')
    expect(headToHead()).toHaveTextContent('3½ : ½')
    expect(within(headToHead()).getByRole('listitem')).toHaveTextContent(
      'Llama 3.3GPT-4.1 mini · v13 wins1 draw0 wins',
    )
  })

  it('says when the two have not met', async () => {
    await openRanking()

    await userEvent.click(row(OSS))
    await userEvent.click(row(MINI_V2))

    expect(headToHead()).toHaveTextContent(
      'GPT-4.1 mini · v2 and GPT-OSS 120B have not finished a Game against each other.',
    )
  })

  it('replaces the Agent chosen first when a third is chosen', async () => {
    await openRanking()

    await userEvent.click(row(LLAMA))
    await userEvent.click(row(MINI_V2))
    await userEvent.click(row(MINI_V1))

    expect(row(LLAMA)).toHaveAttribute('aria-pressed', 'false')
    expect(headToHead()).toHaveTextContent('3 : 1')
  })

  it('is chosen and cleared by keyboard, which keeps its place', async () => {
    await openRanking()

    row(LLAMA).focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.tab()
    await userEvent.keyboard(' ')
    expect(headToHead()).toHaveTextContent('2½ : 1½')

    within(headToHead()).getByRole('button', { name: 'Clear' }).focus()
    await userEvent.keyboard('{Enter}')

    expect(headToHead()).toHaveTextContent('Choose two Agents to see their Games')
    expect(row(LLAMA)).toHaveFocus()

    await userEvent.keyboard(' ')
    expect(row(LLAMA)).toHaveAttribute('aria-pressed', 'true')
    await userEvent.keyboard(' ')
    expect(row(LLAMA)).toHaveAttribute('aria-pressed', 'false')
  })

  it('keeps the choice while a tile is open', async () => {
    await openRanking()
    await userEvent.click(row(LLAMA))
    await userEvent.click(row(MINI_V1))

    await userEvent.click(screen.getByRole('link', { name: '$0.4213 spent so far' }))
    await screen.findByRole('table', { name: 'Cost by agent' })
    await userEvent.keyboard('{Escape}')

    await screen.findByRole('region', { name: 'Scoreboard' })
    expect(headToHead()).toHaveTextContent('3½ : ½')
  })

  it('gives the second Agent of one Model the lighter tint', async () => {
    await openRanking()

    const marks = [MINI_V1, MINI_V2].map((agent) => row(agent).style.borderColor)
    expect(marks).toEqual(['var(--model-gpt)', 'var(--model-gpt-tint)'])
  })

  it('can compare every two of the most Agents an Experiment can have', async () => {
    const many = Array.from({ length: 16 }, (_, n) => ({
      ...MINI_V1,
      id: `00000000-0000-4000-8000-0000000010${String(n + 10)}`,
      name: `gpt-4.1-mini · setup ${String(n + 1)}`,
      harness_version: { ...MINI_V1.harness_version, name: `setup ${String(n + 1)}` },
    }))
    const line = nth(rankedResults.leaderboard, 0)
    server.use(
      http.get('/api/experiments/:id', () => HttpResponse.json({ ...ranked, agents: many })),
      http.get('/api/experiments/:id/results', () =>
        HttpResponse.json({
          ...rankedResults,
          leaderboard: many.map(({ id, name, model, model_display_name, model_short_name }) => ({
            ...line,
            agent: { id, name, model, model_display_name, model_short_name },
          })),
          head_to_head: many.flatMap((a) =>
            many
              .filter((b) => b !== a)
              .map((b) => ({ agent_id: a.id, opponent_id: b.id, wins: 1, draws: 0, losses: 1 })),
          ),
        }),
      ),
    )
    await openRanking()

    await userEvent.click(row(nth(many, 14)))
    await userEvent.click(row(nth(many, 15)))

    expect(within(headToHead()).getAllByRole('listitem')).toHaveLength(1)
    expect(headToHead()).toHaveTextContent('GPT-4.1 mini · setup 15GPT-4.1 mini · setup 16')
  })
})
