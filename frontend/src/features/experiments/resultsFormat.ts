/** How the Results tab writes its numbers (#31). */

const MISSING = '—'

/** A number to `digits` decimals, grouped; a dash when there is none (nothing to divide by). */
export function formatDecimal(value: number | null | undefined, digits: number): string {
  if (value === null || value === undefined) return MISSING
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/** Wins–draws–losses, with en dashes: `2–0–1`. */
export function formatRecord(
  record: Readonly<{ wins: number; draws: number; losses: number }>,
): string {
  return `${String(record.wins)}–${String(record.draws)}–${String(record.losses)}`
}

/** A Rating as Elo ratings are written: whole points, not grouped (`1551`). */
export function formatRating(rating: number): string {
  return String(Math.round(rating))
}
