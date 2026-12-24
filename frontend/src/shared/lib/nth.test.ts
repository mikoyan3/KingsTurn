import { describe, expect, it } from 'vitest'
import { nth } from './nth.ts'

describe('nth', () => {
  it('returns the item at a position the list has', () => {
    expect(nth(['a', 'b', 'c'], 1)).toBe('b')
  })

  it('throws, naming the position and the length, when the list is shorter', () => {
    expect(() => nth(['a', 'b'], 2)).toThrow(new RangeError('No item 2 in a list of 2'))
  })
})
