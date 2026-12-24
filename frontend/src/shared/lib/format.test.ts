import { describe, expect, it } from 'vitest'
import {
  capitalised,
  countOf,
  formatDate,
  formatDateTime,
  formatDecimal,
  formatWords,
  formatNumber,
  nounFor,
  formatPricePerMillion,
  formatShare,
  formatSpend,
  formatTime,
  formatTurnCost,
} from './format.ts'

// Timestamps without an offset are parsed as local time, so these tests do not depend on the
// time zone of the machine running them.
describe('formatDate', () => {
  it('shows an ISO timestamp as DD-MM-YYYY', () => {
    expect(formatDate('2026-12-03T10:15:00')).toBe('03-12-2026')
  })

  it('keeps a date-only ISO string on the same calendar day', () => {
    expect(formatDate('2026-01-09')).toBe('09-01-2026')
  })

  it('rejects a value that is not a date', () => {
    expect(() => formatDate('not a date')).toThrow(RangeError)
  })
})

describe('formatTime', () => {
  it('shows a 24-hour HH:mm time', () => {
    expect(formatTime('2026-12-03T21:05:59')).toBe('21:05')
  })

  it('pads morning hours', () => {
    expect(formatTime('2026-12-03T07:30:00')).toBe('07:30')
  })
})

describe('formatDateTime', () => {
  it('joins the date and the 24-hour time', () => {
    expect(formatDateTime('2026-12-03T00:00:00')).toBe('03-12-2026 00:00')
  })
})

describe('formatTurnCost', () => {
  it('shows USD with 4 decimals', () => {
    expect(formatTurnCost(0.00123)).toBe('$0.0012')
  })

  it('rounds to the 4th decimal', () => {
    expect(formatTurnCost(0.00456789)).toBe('$0.0046')
  })

  it('groups thousands', () => {
    expect(formatTurnCost(1234.5)).toBe('$1,234.5000')
  })
})

describe('formatSpend', () => {
  it('shows fractions of a cent below one dollar', () => {
    expect(formatSpend(0.00072)).toBe('$0.0007')
  })

  it('shows cents from one dollar on', () => {
    expect(formatSpend(12.3456789)).toBe('$12.35')
  })
})

describe('formatNumber', () => {
  it('groups large numbers with commas', () => {
    expect(formatNumber(1234567)).toBe('1,234,567')
  })

  it('leaves small numbers alone', () => {
    expect(formatNumber(42)).toBe('42')
  })
})

describe('formatWords', () => {
  it('spells an API identifier as words', () => {
    expect(formatWords('malformed_tool_call_limit')).toBe('malformed tool call limit')
  })
})

describe('formatPricePerMillion', () => {
  it('shows a Price table entry in USD with 2 decimals, however the API wrote it', () => {
    expect(formatPricePerMillion('0.4')).toBe('$0.40')
    expect(formatPricePerMillion('2')).toBe('$2.00')
    expect(formatPricePerMillion('0.71')).toBe('$0.71')
  })
})

describe('formatShare', () => {
  it('shows a part of a whole as a percentage with 1 decimal', () => {
    expect(formatShare(3.4999, 10)).toBe('35.0%')
    expect(formatShare(2.25, 3.5)).toBe('64.3%')
    expect(formatShare(0.0001, 5)).toBe('0.0%')
  })

  it('shows a dash when the whole is zero, never a division by zero', () => {
    expect(formatShare(0, 0)).toBe('—')
  })
})

describe('countOf', () => {
  it('writes the noun for one and for any other number, which is grouped', () => {
    expect([0, 1, 2, 1200].map((count) => countOf(count, 'game'))).toEqual([
      '0 games',
      '1 game',
      '2 games',
      '1,200 games',
    ])
  })

  it('takes the word for many when adding an s does not make it', () => {
    expect(countOf(2, 'reply', 'replies')).toBe('2 replies')
  })
})

describe('nounFor', () => {
  it('gives the noun alone, for a count the caller writes itself', () => {
    expect([nounFor(1, 'turn'), nounFor(1200, 'turn')]).toEqual(['turn', 'turns'])
  })
})

describe('formatDecimal', () => {
  it('shows a number to the digits asked for, grouped', () => {
    expect([formatDecimal(64.25, 1), formatDecimal(1234, 1), formatDecimal(0.5, 2)]).toEqual([
      '64.3',
      '1,234.0',
      '0.50',
    ])
  })

  it('shows a dash when there is no number', () => {
    expect([formatDecimal(null, 1), formatDecimal(undefined, 1)]).toEqual(['—', '—'])
  })
})

describe('capitalised', () => {
  it('raises the first letter and leaves the rest', () => {
    expect([capitalised('test a move'), capitalised('')]).toEqual(['Test a move', ''])
  })
})
