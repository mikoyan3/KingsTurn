import { describe, expect, it } from 'vitest'
import themeCss from '@/index.css?raw'
import { agentColours, modelColour } from './modelColours.ts'

describe('Model colours', () => {
  it.each([
    ['gpt-4.1-mini', 'var(--model-gpt)'],
    ['Llama-3.3-70B-Instruct', 'var(--model-llama)'],
    ['gpt-oss-120b', 'var(--model-oss)'],
  ])('gives %s its own colour', (model, colour) => {
    expect(modelColour(model)).toBe(colour)
  })

  it('gives the lighter tint on request', () => {
    expect(modelColour('gpt-oss-120b', 'tint')).toBe('var(--model-oss-tint)')
  })

  it('gives a Model outside the Lineup a neutral colour', () => {
    expect(modelColour('some-new-model')).toBe('var(--model-other)')
    expect(modelColour('some-new-model', 'tint')).toBe('var(--model-other-tint)')
  })

  it('gives the second Agent of the same Model the tint, in the order given', () => {
    expect(
      agentColours(['gpt-4.1-mini', 'Llama-3.3-70B-Instruct', 'gpt-4.1-mini', 'gpt-oss-120b']),
    ).toEqual([
      'var(--model-gpt)',
      'var(--model-llama)',
      'var(--model-gpt-tint)',
      'var(--model-oss)',
    ])
  })

  it('has every colour it names defined in both themes', () => {
    const names = ['gpt', 'llama', 'oss', 'other'].flatMap((m) => [
      `--model-${m}`,
      `--model-${m}-tint`,
    ])
    const light = /^:root[^{]*\{([^}]*)\}/m.exec(themeCss)?.[1] ?? ''
    const dark = /^\.dark[^{]*\{([^}]*)\}/m.exec(themeCss)?.[1] ?? ''

    for (const name of names) {
      expect(light).toContain(`${name}:`)
      expect(dark).toContain(`${name}:`)
    }
  })
})
