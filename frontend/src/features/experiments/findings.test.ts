import { describe, expect, it } from 'vitest'
import type { Experiment, ExperimentResults } from './api.ts'
import { aheadTitle, costTitle, gamesTitle, qualityTitle, toolsTitle } from './findings.ts'
import { baseline, fresh } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { nth } from '@/test/nth.ts'

type Row = ExperimentResults['leaderboard'][number]

const THIRD = { id: '00000000-0000-4000-8000-00000000c003', name: 'OSS baseline', model: 'oss' }

/** The fixture's results with each Agent's row changed; the row order stays BLACK, WHITE. */
function resultsWith(
  black: Partial<Row>,
  white: Partial<Row>,
  rest: Partial<ExperimentResults> = {},
): ExperimentResults {
  return {
    ...baselineResults,
    leaderboard: [
      { ...nth(baselineResults.leaderboard, 0), ...black },
      { ...nth(baselineResults.leaderboard, 1), ...white },
    ],
    ...rest,
  }
}

/** Three Agents whose Ratings are `ratings`, best first: BLACK, WHITE, THIRD. */
function threeAgents(ratings: readonly number[], games: readonly number[]) {
  const row = nth(baselineResults.leaderboard, 0)
  const experiment: Experiment = {
    ...baseline,
    agents: [...baseline.agents, { ...nth(baseline.agents, 0), ...THIRD }],
  }
  const results: ExperimentResults = {
    ...baselineResults,
    leaderboard: [BLACK, WHITE, THIRD].map((agent, i) => ({
      ...row,
      agent,
      games: nth(games, i),
      rating: { ...row.rating, rating: nth(ratings, i) },
    })),
  }
  return { experiment, results }
}

function record(wins: number, draws: number, losses: number): Partial<ExperimentResults> {
  return {
    head_to_head: [
      { agent_id: WHITE.id, opponent_id: BLACK.id, wins, draws, losses },
      { agent_id: BLACK.id, opponent_id: WHITE.id, wins: losses, draws, losses: wins },
    ],
  }
}

describe('who is ahead', () => {
  it('names the Model with more wins of two Agents, with care below 5 Games', () => {
    expect(aheadTitle(baseline, resultsWith({}, {}, record(1, 2, 1)))).toBe(
      'The score is level so far',
    )
    expect(aheadTitle(baseline, resultsWith({}, {}, record(1, 0, 3)))).toBe(
      'claude-test is ahead so far',
    )
    expect(aheadTitle(baseline, resultsWith({}, {}, record(4, 0, 1)))).toBe('gpt-test is ahead')
  })

  it('names the whole Agent when two share a Model', () => {
    const experiment: Experiment = {
      ...baseline,
      agents: baseline.agents.map((agent) => ({ ...agent, model: 'gpt-test' })),
    }

    expect(aheadTitle(experiment, baselineResults)).toBe(`${BLACK.name} is ahead so far`)
  })

  it('goes by Rating among three, counting the Games of the one with fewer', () => {
    const { experiment, results } = threeAgents([1600, 1500, 1400], [8, 4, 4])
    expect(aheadTitle(experiment, results)).toBe('claude-test is ahead so far')

    const enough = threeAgents([1600, 1500, 1400], [8, 5, 3])
    expect(aheadTitle(enough.experiment, enough.results)).toBe('claude-test is ahead')

    const oneWaiting = threeAgents([1600, 1500, 1400], [2, 0, 2])
    expect(aheadTitle(oneWaiting.experiment, oneWaiting.results)).toBe(
      'claude-test is ahead so far',
    )

    // Both are shown as 1550.
    const level = threeAgents([1550.3, 1549.8, 1400], [8, 8, 8])
    expect(aheadTitle(level.experiment, level.results)).toBe('The top Ratings are level')
  })

  it('is neutral without results, without a Game between the two, and for one Agent', () => {
    expect(aheadTitle(baseline, undefined)).toBe('Who is ahead')
    expect(aheadTitle(baseline, { ...baselineResults, head_to_head: [] })).toBe('Who is ahead')
    expect(aheadTitle(fresh, baselineResults)).toBe('Who is ahead')
  })
})

describe('play quality', () => {
  it('names the more accurate Model from a gap of 2 points', () => {
    const title = (black: number, white: number) =>
      qualityTitle(
        baseline,
        resultsWith({ accuracy: black, games: 6 }, { accuracy: white, games: 6 }),
      )
    expect(title(82, 80)).toBe('claude-test plays more accurately')
    expect(title(81.9, 80)).toBe('Play is evenly matched')
  })

  it('counts only judged Games towards the 5', () => {
    const results = resultsWith({ games: 6 }, { games: 6 }, { games_awaiting_evaluation: 2 })

    expect(qualityTitle(baseline, results)).toBe('gpt-test plays more accurately so far')
  })

  it('says "most" among three Agents', () => {
    const { experiment, results } = threeAgents([1600, 1500, 1400], [8, 8, 8])
    const [first, ...others] = results.leaderboard
    if (!first) throw new Error('no row')

    expect(
      qualityTitle(experiment, {
        ...results,
        leaderboard: [{ ...first, accuracy: 90 }, ...others],
      }),
    ).toBe('claude-test plays most accurately')
  })

  it('is neutral while an Accuracy is missing', () => {
    expect(qualityTitle(baseline, resultsWith({ accuracy: null }, {}))).toBe('Play quality')
    expect(qualityTitle(baseline, undefined)).toBe('Play quality')
  })
})

describe('tool use', () => {
  it('names the Model that calls Tools more often', () => {
    expect(toolsTitle(baseline, baselineResults)).toBe(
      'gpt-test makes more tool calls per Turn so far',
    )
  })

  it('says when they are about even, and is neutral while a rate is missing', () => {
    const results = resultsWith({ tool_calls_per_turn: 1.55, games: 9 }, { games: 9 })
    expect(toolsTitle(baseline, results)).toBe('Tool calls per Turn are about even')
    expect(toolsTitle(baseline, resultsWith({ tool_calls_per_turn: null }, {}))).toBe('Tool use')
  })
})

describe('Games and cost', () => {
  const of = (finished: number, queued: number, spend: string): Experiment => ({
    ...baseline,
    games: { queued, running: 0, finished, aborted: 0 },
    spend_usd: spend,
  })

  it('say how far the Experiment is, "so far" below 5 finished Games', () => {
    expect(gamesTitle(of(4, 2, '0'))).toBe('4 of 6 Games played so far')
    expect(gamesTitle(of(6, 0, '0'))).toBe('6 of 6 Games played')
    expect(costTitle(of(4, 2, '0.4213'))).toBe('$0.4213 spent so far')
    expect(costTitle(of(5, 1, '3.5'))).toBe('$3.50 spent')
  })

  it('say so when there is nothing yet', () => {
    expect(gamesTitle(fresh)).toBe('No Games yet')
    expect(costTitle(fresh)).toBe('Nothing spent yet')
  })
})
