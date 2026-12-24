/** How an Experiment's results are written (#31). */
import { formatNumber } from '@/shared/lib/format.ts'

const MISSING = '—'

/** The wins, draws and losses of one side. */
export type WinDrawLoss = Readonly<{ wins: number; draws: number; losses: number }>

/** How many Games a record counts. */
export function gamesIn({ wins, draws, losses }: WinDrawLoss): number {
  return wins + draws + losses
}

/** `1 game`, `3 games`, `1,200 moves`. */
export function countOf(count: number, noun: string): string {
  return `${formatNumber(count)} ${noun}${count === 1 ? '' : 's'}`
}

/** A number to `digits` decimals, grouped; a dash when there is none (nothing to divide by). */
export function formatDecimal(value: number | null | undefined, digits: number): string {
  if (value === null || value === undefined) return MISSING
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/** Wins–draws–losses, with en dashes: `2–0–1`. */
export function formatRecord(record: WinDrawLoss): string {
  return `${String(record.wins)}–${String(record.draws)}–${String(record.losses)}`
}

/** A match score from one Agent's view, a draw as half a point each: `2½ : 1½`. */
export function formatMatchScore({ wins, draws, losses }: WinDrawLoss): string {
  return formatPointsPair(wins + draws / 2, losses + draws / 2)
}

/** Two sides' points, in halves: `2½ : 1½`. */
export function formatPointsPair(left: number, right: number): string {
  return `${formatPoints(left)} : ${formatPoints(right)}`
}

/** `2`, `2½`, `½`. */
function formatPoints(points: number): string {
  const whole = Math.floor(points)
  if (points - whole < 0.5) return String(whole)
  return whole === 0 ? '½' : `${String(whole)}½`
}

/** A Rating as Elo ratings are written: whole points, not grouped (`1551`). */
export function formatRating(rating: number): string {
  return String(Math.round(rating))
}
