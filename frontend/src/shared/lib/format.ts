/**
 * The one place that turns API values into display text (product design §9).
 *
 * - The API sends dates and times as ISO 8601; the UI shows DD-MM-YYYY and 24-hour HH:mm in the
 *   browser's time zone.
 * - Money is USD: 4 decimals for a Turn (fractions of a cent matter), 2 for a Game.
 * - Large numbers are grouped: 1,234,567.
 *
 * Use these helpers instead of `toLocaleString` so every screen formats the same way.
 */

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

function parseIso(iso: string): Date {
  // `new Date('2026-12-03')` is UTC midnight, which shows as the previous day west of Greenwich.
  // A date-only string names a calendar day, so build it in local time instead.
  const dateOnly = DATE_ONLY.exec(iso)
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(iso)
  if (Number.isNaN(date.getTime())) throw new RangeError(`Not an ISO 8601 date: ${iso}`)
  return date
}

const pad = (value: number): string => String(value).padStart(2, '0')

/** `2026-12-03T10:15:00Z` → `03-12-2026` (local time zone). */
export function formatDate(iso: string): string {
  const date = parseIso(iso)
  return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`
}

/** `2026-12-03T21:05:59Z` → `21:05` (24-hour, local time zone). */
export function formatTime(iso: string): string {
  const date = parseIso(iso)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** `2026-12-03T21:05:00Z` → `03-12-2026 21:05`. */
export function formatDateTime(iso: string): string {
  return `${formatDate(iso)} ${formatTime(iso)}`
}

const usd = (decimals: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })

const turnCost = usd(4)
const gameCost = usd(2)
const grouped = new Intl.NumberFormat('en-US')

/**
 * Money spent so far (the Game queue's status line): 4 decimals below one dollar, where the first
 * Turns cost fractions of a cent, then 2. `0.00072` → `$0.0007`, `12.345` → `$12.35`.
 */
export function formatSpend(amountUsd: number): string {
  return (amountUsd < 1 ? turnCost : gameCost).format(amountUsd)
}

/** A Spending cap or other whole budget, to the cent: `10` → `$10.00`. */
export function formatUsd(amountUsd: number): string {
  return gameCost.format(amountUsd)
}

/** Cost of one Turn: `0.00123` → `$0.0012`. */
export function formatTurnCost(amountUsd: number): string {
  return turnCost.format(amountUsd)
}

/**
 * A Price table entry, USD per 1M tokens, from the API's decimal string: `'0.4'` → `$0.40`.
 * Prices have two decimals (backend `domain/pricing.py`), so the number is exact here.
 */
export function formatPricePerMillion(decimal: string): string {
  return gameCost.format(Number(decimal))
}

/** Counts and other large numbers: `1234567` → `1,234,567`. */
export function formatNumber(value: number): string {
  return grouped.format(value)
}

const share = new Intl.NumberFormat('en-US', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/** The noun for `count` things, for a count the caller writes itself: `reply`, `replies`. */
export function nounFor(count: number, noun: string, many = `${noun}s`): string {
  return count === 1 ? noun : many
}

/** A count with its noun, the number grouped: `1 game`, `3 games`, `1,200 moves`. */
export function countOf(count: number, noun: string, many?: string): string {
  return `${formatNumber(count)} ${nounFor(count, noun, many)}`
}

/** A number to `digits` decimals, grouped; a dash when there is none (nothing to divide by). */
export function formatDecimal(value: number | null | undefined, digits: number): string {
  if (value === null || value === undefined) return '—'
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/** `text` with its first letter in upper case. */
export function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * `part` as a share of `whole`, e.g. spend against a Spending cap: `(3.5, 10)` → `35.0%`. A dash
 * when `whole` is 0: there is nothing to divide by, and 0% would claim there was.
 */
export function formatShare(part: number, whole: number): string {
  return whole === 0 ? '—' : share.format(part / whole)
}

/** An API identifier as words: `illegal_move_limit` → `illegal move limit`. */
export function formatWords(identifier: string): string {
  return identifier.replaceAll('_', ' ')
}
