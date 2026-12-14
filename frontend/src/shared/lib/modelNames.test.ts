import { describe, expect, it } from 'vitest'
import { agentName, agentSetup, modelName, modelShortName } from './modelNames.ts'

const GPT = { model: 'gpt-4.1-mini', model_display_name: 'GPT-4.1 mini', model_short_name: 'GPT' }
const RETIRED = { model: 'retired-model', model_display_name: null, model_short_name: null }

describe('Model names', () => {
  it('shows a Lineup Model by its display name', () => {
    expect(modelName(GPT)).toBe('GPT-4.1 mini')
  })

  it('shows a Model outside the Lineup by its deployment name', () => {
    expect(modelName(RETIRED)).toBe('retired-model')
  })

  it('shows the short name where space is tight, the deployment name outside the Lineup', () => {
    expect([modelShortName(GPT), modelShortName(RETIRED)]).toEqual(['GPT', 'retired-model'])
  })
})

describe('Agent names', () => {
  it('shows an Agent as its display name and the setup its name gives', () => {
    const agent = { ...GPT, name: 'gpt-4.1-mini · native-bare-v2' }

    expect([agentName(agent), agentSetup(agent)]).toEqual([
      'GPT-4.1 mini · native-bare-v2',
      'native-bare-v2',
    ])
  })

  it('takes the setup from the caller when it is given', () => {
    expect(agentName({ ...GPT, name: 'anything' }, 'move only')).toBe('GPT-4.1 mini · move only')
  })

  it('keeps a name that is not a Model and a setup as it is', () => {
    const named = { ...GPT, name: 'GPT baseline' }

    expect([agentName(named), agentSetup(named)]).toEqual(['GPT baseline', null])
  })

  it('names an Agent of a Model outside the Lineup by the deployment name', () => {
    expect(agentName({ ...RETIRED, name: 'retired-model · v1' })).toBe('retired-model · v1')
  })
})
