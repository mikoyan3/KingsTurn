import { describe, expect, it } from 'vitest'
import {
  checkExperiment,
  MAX_CAP_USD,
  MAX_ESTIMATED_PAIRS,
  MAX_NAME_LENGTH,
  MAX_QUEUED_PAIRS,
  queuePairsPlan,
  type AgentPick,
  type ExperimentFields,
} from './experimentDraft.ts'

const SETUP_ID = '00000000-0000-4000-8000-00000000d001'
const AGENT = { model: 'gpt-4.1-mini', harness_version_id: SETUP_ID }

function picks(count: number): AgentPick[] {
  return Array.from({ length: count }, (_, key) => ({
    key,
    model: 'gpt-4.1-mini',
    harnessVersionId: SETUP_ID,
  }))
}

/** A "New experiment" form that can be created and estimated; override what a test is about. */
function fields(change: Partial<ExperimentFields> = {}): ExperimentFields {
  return {
    name: 'Harness v1 vs v2',
    picks: picks(2),
    openingSuite: 'v1',
    cap: '5',
    pairs: '2',
    ...change,
  }
}

describe('the limits the forms state', () => {
  it('are those of the API contract', () => {
    expect([MAX_NAME_LENGTH, MAX_CAP_USD, MAX_ESTIMATED_PAIRS, MAX_QUEUED_PAIRS]).toEqual([
      200, 1000, 50, 50,
    ])
  })
})

describe('the Experiment of the "New experiment" form', () => {
  const typed = fields({ name: ' Harness v1 vs v2 ', openingSuite: ' v1 ', cap: ' 5 ' })

  it('is created from the trimmed fields', () => {
    expect(checkExperiment(typed).draft).toEqual({
      name: 'Harness v1 vs v2',
      agents: [AGENT, AGENT],
      opening_suite: 'v1',
      spending_cap_usd: '5',
    })
  })

  it('is estimated with its number of Game pairs', () => {
    expect(checkExperiment(typed).estimatePlan).toEqual({
      agents: [AGENT, AGENT],
      opening_suite: 'v1',
      spending_cap_usd: '5',
      pairs: 2,
    })
  })

  it('misses nothing when every field is filled in', () => {
    expect(checkExperiment(typed)).toMatchObject({
      isCapValid: true,
      isPairsValid: true,
      missing: [],
    })
  })

  it('says everything that is missing, in the order of the form', () => {
    const checked = checkExperiment(
      fields({
        name: ' ',
        picks: [{ key: 0, model: '', harnessVersionId: '' }],
        openingSuite: '',
        cap: '',
      }),
    )

    expect(checked.draft).toBeNull()
    expect(checked.missing).toEqual([
      'a name',
      'a model and an AI setup for every agent',
      'an opening suite',
      'a spending cap above $0 and at most $1000',
    ])
  })

  it.each([
    ['Model', { key: 0, model: '', harnessVersionId: SETUP_ID }],
    ['AI setup', { key: 0, model: 'gpt-4.1-mini', harnessVersionId: '' }],
  ])('misses an Agent without its %s', (_part, pick) => {
    expect(checkExperiment(fields({ picks: [pick] })).missing).toEqual([
      'a model and an AI setup for every agent',
    ])
  })

  it.each(['', '  ', '0', '-1', '1000.01', 'ten', '0x10', '1e1', '+5'])(
    'takes no spending cap of "%s"',
    (cap) => {
      expect(checkExperiment(fields({ cap }))).toMatchObject({
        isCapValid: false,
        draft: null,
        estimatePlan: null,
        missing: ['a spending cap above $0 and at most $1000'],
      })
    },
  )

  it.each(['0.01', '1000'])('takes a spending cap of "%s"', (cap) => {
    const checked = checkExperiment(fields({ cap }))

    expect(checked.isCapValid).toBe(true)
    expect(checked.draft?.spending_cap_usd).toBe(cap)
  })

  it.each(['', '0', '51', '1.5', '-1', 'two', '0x10', '1e1'])(
    'is created but not estimated with "%s" Game pairs',
    (pairs) => {
      const checked = checkExperiment(fields({ pairs }))

      expect(checked).toMatchObject({ isPairsValid: false, estimatePlan: null, missing: [] })
      expect(checked.draft).not.toBeNull()
    },
  )

  it.each([
    ['an Agent without its Model', { picks: [{ key: 0, model: '', harnessVersionId: SETUP_ID }] }],
    ['an empty Opening suite', { openingSuite: ' ' }],
  ])('is not created with %s', (_what, change) => {
    expect(checkExperiment(fields(change)).draft).toBeNull()
  })

  it.each([
    [
      'an Agent without its Model',
      { picks: [...picks(1), { key: 1, model: '', harnessVersionId: SETUP_ID }] },
    ],
    [
      'an Agent without its AI setup',
      { picks: [...picks(1), { key: 1, model: 'gpt-4.1-mini', harnessVersionId: '' }] },
    ],
    ['an empty Opening suite', { openingSuite: ' ' }],
  ])('is not estimated with %s, which the API would refuse', (_what, change) => {
    expect(checkExperiment(fields(change)).estimatePlan).toBeNull()
  })

  it.each([
    ['1', 1],
    ['50', 50],
  ])('is estimated with "%s" Game pairs', (pairs, sent) => {
    expect(checkExperiment(fields({ pairs })).estimatePlan?.pairs).toBe(sent)
  })

  it('is created but not estimated with one Agent', () => {
    const checked = checkExperiment(fields({ picks: picks(1) }))

    expect(checked.draft?.agents).toEqual([AGENT])
    expect(checked.estimatePlan).toBeNull()
  })

  it('takes 16 Agents', () => {
    const checked = checkExperiment(fields({ picks: picks(16) }))

    expect(checked.draft?.agents).toHaveLength(16)
    expect(checked.estimatePlan?.agents).toHaveLength(16)
  })

  it('takes no 17th Agent, and says so', () => {
    expect(checkExperiment(fields({ picks: picks(17) }))).toMatchObject({
      draft: null,
      estimatePlan: null,
      missing: ['16 agents or fewer'],
    })
  })
})

describe('the Game pairs to queue', () => {
  const FIRST = '00000000-0000-4000-8000-00000000c001'
  const SECOND = '00000000-0000-4000-8000-00000000c002'
  const roundRobin = { pairs: '3', mode: 'round-robin', first: FIRST, second: SECOND } as const
  const betweenTwo = { ...roundRobin, mode: 'two' } as const

  it('name no Agent for a round-robin', () => {
    expect(queuePairsPlan(roundRobin, 2)).toEqual({ pairs: 3 })
  })

  it('name the two chosen Agents', () => {
    expect(queuePairsPlan(betweenTwo, 3)).toEqual({ pairs: 3, agent_ids: [FIRST, SECOND] })
  })

  it('are none for a round-robin of one Agent', () => {
    expect(queuePairsPlan(roundRobin, 1)).toBeNull()
  })

  it('are none between an Agent and itself', () => {
    expect(queuePairsPlan({ ...betweenTwo, second: FIRST }, 2)).toBeNull()
  })

  it.each(['', ' ', '0', '51', '1.5', '0x10', '1e1'])('are none with "%s" pairs', (pairs) => {
    expect(queuePairsPlan({ ...roundRobin, pairs }, 2)).toBeNull()
  })

  it('are at most 50 per pairing', () => {
    expect(queuePairsPlan({ ...roundRobin, pairs: '50' }, 2)).toEqual({ pairs: 50 })
  })
})
