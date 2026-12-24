import { describe, expect, it } from 'vitest'
import { typedDecimal, typedWholeNumber } from './typedNumber.ts'

/** Notations that `Number` reads, and texts that are no number. */
const NOT_PLAIN_DIGITS = [
  '',
  ' ',
  '0x10',
  '0b11',
  '0o7',
  '1e1',
  '+5',
  '-1',
  'Infinity',
  '1,5',
  'ten',
]

describe('a whole number as typed', () => {
  it.each([
    ['0', 0],
    ['16', 16],
    [' 007 ', 7],
    ['2.0', 2],
  ])('reads "%s"', (text, value) => {
    expect(typedWholeNumber(text)).toBe(value)
  })

  it.each([...NOT_PLAIN_DIGITS, '1.5', '1.01'])('is none for "%s"', (text) => {
    expect(typedWholeNumber(text)).toBeUndefined()
  })
})

describe('a decimal number as typed', () => {
  it.each([
    ['16', 16],
    ['0.01', 0.01],
    ['.5', 0.5],
    ['5.', 5],
    [' 2.50 ', 2.5],
  ])('reads "%s"', (text, value) => {
    expect(typedDecimal(text)).toBe(value)
  })

  it.each([...NOT_PLAIN_DIGITS, '.', '1.2.3'])('is none for "%s"', (text) => {
    expect(typedDecimal(text)).toBeUndefined()
  })
})
