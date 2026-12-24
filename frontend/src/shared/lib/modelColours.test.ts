import { describe, expect, it } from 'vitest'
import { agentFill, modelColour, modelFill } from './modelColours.ts'

describe('modelColour', () => {
  it('gives each Lineup Model its own token, and any other Model the neutral one', () => {
    expect(
      ['gpt-4.1-mini', 'Llama-3.3-70B-Instruct', 'gpt-oss-120b', 'gpt-test'].map((model) =>
        modelColour(model),
      ),
    ).toEqual(['var(--model-gpt)', 'var(--model-llama)', 'var(--model-oss)', 'var(--model-other)'])
  })

  it('gives the second Agent of the same Model the lighter tint', () => {
    expect(modelColour('gpt-oss-120b', true)).toBe('var(--model-oss-tint)')
  })
})

describe('agentFill', () => {
  const gpt = { id: 'b', model: 'gpt-4.1-mini' }

  it('fills an Agent with its Model’s solid fill and the text colour on it', () => {
    expect(agentFill(gpt, [{ id: 'c', model: 'Llama-3.3-70B-Instruct' }])).toEqual({
      fill: 'var(--model-gpt-fill)',
      text: 'var(--model-gpt-fill-text)',
    })
  })

  it('gives the second Agent of the same Model the tint fill', () => {
    expect(agentFill(gpt, [{ id: 'a', model: 'gpt-4.1-mini' }])).toEqual({
      fill: 'var(--model-gpt-tint-fill)',
      text: 'var(--model-gpt-tint-fill-text)',
    })
  })
})

describe('modelFill', () => {
  it('fills what stands for a Model alone with its solid fill, never the tint', () => {
    expect(modelFill('gpt-oss-120b')).toEqual({
      fill: 'var(--model-oss-fill)',
      text: 'var(--model-oss-fill-text)',
    })
  })
})
