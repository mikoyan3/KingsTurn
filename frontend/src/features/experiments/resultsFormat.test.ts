import { describe, expect, it } from 'vitest'
import { formatPointsPair, formatRating, formatRecord } from './resultsFormat.ts'

describe('results in words and numbers', () => {
  it('groups the thousands of a record', () => {
    expect(formatRecord({ wins: 1200, draws: 3, losses: 14_500 })).toBe('1,200–3–14,500')
  })

  it.each([
    [2.5, 1.5, '2½ : 1½'],
    [0.5, 0, '½ : 0'],
    [1200.5, 1000, '1,200½ : 1,000'],
  ])('writes a score of %d to %d in halves, thousands grouped', (left, right, score) => {
    expect(formatPointsPair(left, right)).toBe(score)
  })

  it('does not group a Rating, as Elo ratings are written', () => {
    expect(formatRating(1550.89)).toBe('1551')
  })
})
