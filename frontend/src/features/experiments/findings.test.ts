import { describe, expect, it } from 'vitest'
import type { Experiment, ExperimentResults } from './api.ts'
import {
  aheadSentence,
  aheadTitle,
  blundersTitle,
  costPace,
  costTitle,
  gamesTitle,
  illegalMovesTitle,
  qualityTitle,
  steadinessTitle,
  toolsTitle,
} from './findings.ts'
import { baseline, fresh } from '@/test/fixtures/experiments.ts'
import { BLACK, WHITE } from '@/test/fixtures/game.ts'
import { baselineResults } from '@/test/fixtures/results.ts'
import { nth } from '@/shared/lib/nth.ts'

type Row = ExperimentResults['leaderboard'][number]

const THIRD = {
  id: '00000000-0000-4000-8000-00000000c003',
  name: 'OSS baseline',
  model: 'oss',
  model_display_name: null,
  model_short_name: null,
}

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
  it('says that the score of two Agents is level', () => {
    expect(aheadTitle(baseline, resultsWith({}, {}, record(1, 2, 1)))).toBe(
      'The score is level so far',
    )
  })

  it('names the Model with more wins of two Agents, with care below 5 Games', () => {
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
  })

  it('says that the top Ratings are level when they are shown as equal', () => {
    // Both are shown as 1550.
    const level = threeAgents([1550.3, 1549.8, 1400], [8, 8, 8])
    expect(aheadTitle(level.experiment, level.results)).toBe('The top ratings are level')
  })

  it('says why the leader of two is ahead, by the measures it leads, with care below 5 Games', () => {
    // claude-test leads 2 : 1 and tries fewer illegal moves; gpt-test leads the other measures.
    expect(aheadSentence(baseline, baselineResults)).toBe(
      'claude-test tries fewer illegal moves. 3 games is a small sample, so this could still change.',
    )
    const better = resultsWith(
      {
        accuracy: 80,
        move_classes: { ...nth(baselineResults.leaderboard, 0).move_classes, great: 9 },
      },
      {},
      record(1, 0, 4),
    )
    expect(aheadSentence(baseline, better)).toBe(
      'claude-test plays more accurately, finds best or great moves more often and tries fewer ' +
        'illegal moves. Based on 5 games between them.',
    )
  })

  it('says when the leader leads no measure', () => {
    const none = resultsWith({ illegal_move_attempts_per_100_turns: 90 }, {}, record(1, 0, 4))
    expect(aheadSentence(baseline, none)).toBe(
      'claude-test wins more games, though not on these measures. Based on 5 games between them.',
    )
  })

  it('says that the score is level, with the size of the sample', () => {
    expect(aheadSentence(baseline, resultsWith({}, {}, record(0, 1, 0)))).toBe(
      'The score is level. 1 game is a small sample, so this could still change.',
    )
  })

  it('has no sentence before the two have finished a Game', () => {
    expect(aheadSentence(baseline, { ...baselineResults, head_to_head: [] })).toBeNull()
  })

  it('has no sentence for three Agents', () => {
    expect(
      aheadSentence(threeAgents([1600, 1500, 1400], [8, 4, 4]).experiment, baselineResults),
    ).toBeNull()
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

describe('the graphs of play quality', () => {
  const many = { games: 6 }

  it('names the Model that blunders more, from a gap of 1 Blunder per 100 Moves', () => {
    const title = (black: number | null, white: number) =>
      blundersTitle(
        baseline,
        resultsWith(
          { ...many, blunders_per_100_moves: black },
          { ...many, blunders_per_100_moves: white },
        ),
      )
    expect(title(8, 7)).toBe('claude-test blunders more often')
    expect(title(7.9, 7)).toBe('Blunders are about equally frequent')
  })

  it('says when there are no Blunders', () => {
    const none = { ...many, blunders_per_100_moves: 0 }

    expect(blundersTitle(baseline, resultsWith(none, none))).toBe('No blunders')
  })

  it('is neutral about Blunders while a rate is missing', () => {
    const results = resultsWith({ ...many, blunders_per_100_moves: null }, many)

    expect(blundersTitle(baseline, results)).toBe('How good the moves are')
  })

  it('words a finding about Blunders with care while few Games are judged', () => {
    expect(blundersTitle(baseline, baselineResults)).toBe('gpt-test blunders more often so far')
    const waiting = resultsWith(many, many, { games_awaiting_evaluation: 2 })
    expect(blundersTitle(baseline, waiting)).toBe('gpt-test blunders more often so far')
  })

  const steadiness = (first: readonly number[], second: readonly number[]) =>
    steadinessTitle([
      { name: 'gpt-test', accuracies: first },
      { name: 'claude-test', accuracies: second },
    ])

  it('names the Model whose Accuracy varies less, from a gap of 2 points', () => {
    // Standard deviations 1 and 10.
    expect(steadiness([80, 82, 80, 82, 80, 82], [60, 80, 60, 80, 60, 80])).toBe(
      'gpt-test is steadier from game to game',
    )
    expect(steadiness([80, 82, 80, 82], [60, 80, 60, 80])).toBe(
      'gpt-test is steadier from game to game so far',
    )
    // Standard deviations 1 and 2.
    expect(steadiness([80, 82, 80, 82, 80, 82], [70, 74, 70, 74, 70, 74])).toBe(
      'The agents are about equally steady',
    )
  })

  it('is neutral about steadiness while an Agent has one judged Game', () => {
    expect(steadiness([80, 82, 80, 82, 80, 82], [70])).toBe('How accuracy varies from game to game')
  })

  const noAttempts = { ...many, illegal_move_attempts_per_100_turns: 0 }
  const illegalTitle = (white: Partial<Row>) =>
    illegalMovesTitle(baseline, resultsWith(noAttempts, white))

  it('says who tries more illegal moves, and when, once both parts have enough Turns', () => {
    const plays = (early: number, late: number, turns = 20) => ({
      ...many,
      illegal_move_attempts_per_100_turns: 30,
      illegal_move_attempts_by_move_number: [
        { move_number: 10, turns, illegal_move_attempts: early },
        { move_number: 11, turns, illegal_move_attempts: late },
      ],
    })

    expect(illegalTitle(plays(1, 11))).toBe(
      'gpt-test tries more illegal moves, above all after move 10',
    )
    expect(illegalTitle(plays(11, 1))).toBe(
      'gpt-test tries more illegal moves, above all in the first 10 moves',
    )
    expect(illegalTitle(plays(6, 6))).toBe('gpt-test tries more illegal moves')
    expect(illegalTitle(plays(1, 11, 19))).toBe('gpt-test tries more illegal moves')
    expect(illegalTitle({ ...plays(1, 11), games: 4 })).toBe(
      'gpt-test tries more illegal moves so far, above all after move 10',
    )
  })

  it('says when no illegal move was tried', () => {
    expect(illegalTitle(noAttempts)).toBe('No illegal moves tried')
  })

  it('is neutral about illegal moves while a rate is missing', () => {
    expect(illegalTitle({ illegal_move_attempts_per_100_turns: null })).toBe(
      'When illegal moves are tried',
    )
  })

  it('says "most" among three Agents', () => {
    const { experiment, results } = threeAgents([1600, 1500, 1400], [8, 8, 8])
    const [first, ...others] = results.leaderboard
    if (!first) throw new Error('no row')
    const worst = { ...first, blunders_per_100_moves: 90, illegal_move_attempts_per_100_turns: 50 }
    const three = { ...results, leaderboard: [worst, ...others] }

    expect(blundersTitle(experiment, three)).toBe('claude-test blunders most often')
    expect(illegalMovesTitle(experiment, three)).toBe('claude-test tries the most illegal moves')
  })
})

describe('tool use', () => {
  it('names the Model that calls Tools more often', () => {
    expect(toolsTitle(baseline, baselineResults)).toBe(
      'gpt-test makes more tool calls per turn so far',
    )
  })

  it('says when they are about even', () => {
    const results = resultsWith({ tool_calls_per_turn: 1.55, games: 9 }, { games: 9 })
    expect(toolsTitle(baseline, results)).toBe('Tool calls per turn are about even')
  })

  it('is neutral while a rate is missing', () => {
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
    expect(gamesTitle(of(4, 2, '0'))).toBe('4 of 6 games played so far')
    expect(gamesTitle(of(6, 0, '0'))).toBe('6 of 6 games played')
  })

  it('say what is spent, "so far" below 5 finished Games', () => {
    expect(costTitle(of(4, 2, '0.4213'))).toBe('$0.4213 spent so far')
    expect(costTitle(of(5, 1, '3.5'))).toBe('$3.50 spent')
  })

  it('say so when there is nothing yet', () => {
    expect(gamesTitle(fresh)).toBe('No games yet')
    expect(costTitle(fresh)).toBe('Nothing spent yet')
  })

  it('tell what the games still to play cost at the pace of those played or aborted', () => {
    // $0.4213 over 3 finished and 1 aborted Game, for 1 queued and 1 running.
    expect(costPace(baseline)).toBe('At this pace the remaining 2 games cost about $0.21.')
    expect(costPace(of(4, 1, '0.4'))).toBe('At this pace the remaining game costs about $0.10.')
  })

  it('tell no pace before a game was paid for, or with none left to play', () => {
    expect(costPace(of(0, 2, '0'))).toBeNull()
    expect(costPace(of(4, 0, '0.4'))).toBeNull()
    expect(costPace(of(4, 2, '0'))).toBeNull()
  })
})
