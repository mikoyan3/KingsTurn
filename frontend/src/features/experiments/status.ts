import { formatNumber } from '@/shared/lib/format.ts'
import type { Experiment, ExperimentGame } from './api.ts'

/** How many Games an Experiment has, whatever their status. */
export function gameCount(games: Experiment['games']): number {
  return games.queued + games.running + games.finished + games.aborted
}

/** How many of an Experiment's Games have a result: `3 of 6 Games played, 1 aborted`. */
export function progressText(games: Experiment['games']): string {
  const total = gameCount(games)
  if (total === 0) return 'No Games yet'
  const aborted = games.aborted === 0 ? '' : `, ${formatNumber(games.aborted)} aborted`
  return `${formatNumber(games.finished)} of ${formatNumber(total)} Games played${aborted}`
}

const STATUS_LABELS: Record<Experiment['status'], string> = {
  new: 'New',
  active: 'Active',
  idle: 'Idle',
}

/** The Experiment status as the screens show it (CONTEXT.md: Experiment status). */
export function statusLabel(status: Experiment['status']): string {
  return STATUS_LABELS[status]
}

const GAME_STATUS_LABELS: Record<ExperimentGame['status'], string> = {
  queued: 'Queued',
  running: 'Running',
  finished: 'Finished',
  aborted: 'Aborted',
}

/** A Game's status as the screens show it. */
export function gameStatusLabel(status: ExperimentGame['status']): string {
  return GAME_STATUS_LABELS[status]
}
