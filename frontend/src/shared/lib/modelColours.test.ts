import { describe, expect, it } from 'vitest'
import { modelColour } from './modelColours.ts'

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
