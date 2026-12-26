// @vitest-environment node
// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The pace of the weights station (design 12.2): 6 tokens with 8 numbers each are 48 new numbers.
import { describe, expect, it } from 'vitest'
import { SCENE_WORDS } from '../words.ts'
import { COLUMNS, ROWS, weighingAt } from './weighing.ts'

describe('the weights station', () => {
  it('writes the new numbers of the first layer as its work goes on', () => {
    expect(weighingAt(0, null)).toEqual({ layer: 1, fill: 0 })
    expect(weighingAt(0.5, null).fill).toBeCloseTo(24, 6)
    expect(weighingAt(1, null)).toEqual({ layer: 1, fill: 48 })
  })

  it('holds a finished layer for a moment, then weighs the next one', () => {
    expect(weighingAt(1, 0)).toEqual({ layer: 1, fill: 48 })
    expect(weighingAt(1, 1.2)).toEqual({ layer: 1, fill: 48 })
    // Half-way between 1.2 and 3.6, when the second layer is written.
    const half = weighingAt(1, 2.4)
    expect(half.layer).toBe(2)
    expect(half.fill).toBeCloseTo(24, 6)
    expect(weighingAt(1, 3.7)).toEqual({ layer: 2, fill: 48 })
    // One round takes 4.6 s.
    expect(weighingAt(1, 4.7)).toEqual({ layer: 2, fill: 48 })
    expect(weighingAt(1, 7).layer).toBe(3)
  })

  it('counts the tokens and numbers that its words name', () => {
    expect(SCENE_WORDS.weights.numbers.note).toBe(
      `the last ${String(ROWS)} tokens, ${String(COLUMNS)} numbers each`,
    )
  })
})
