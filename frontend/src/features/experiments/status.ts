import type { Experiment, ExperimentGame } from './api.ts'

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
