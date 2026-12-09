import type { Experiment } from './api.ts'

/** How many Games an Experiment has, whatever their status. */
export function gameCount(games: Experiment['games']): number {
  return games.queued + games.running + games.finished + games.aborted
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
