import { formatNumber } from '@/shared/lib/format.ts'
import type { Experiment, ExperimentGame } from './api.ts'
import { countOf } from './resultsFormat.ts'

/** How many Games an Experiment has, whatever their status. */
export function gameCount(games: Experiment['games']): number {
  return games.queued + games.running + games.finished + games.aborted
}

/**
 * An Experiment's progress in one line, in sentence case (Final mix, #256): whether a Game is live,
 * else its Experiment status, then how many Games have a result: `A game is live. 3 of 6 games
 * played, 1 aborted`, `Idle. 4 games played`.
 */
export function progressText(experiment: Pick<Experiment, 'games' | 'status'>): string {
  const { games } = experiment
  const state = games.running > 0 ? 'A game is live' : statusLabel(experiment.status)
  const total = gameCount(games)
  if (total === 0) return `${state}. No games yet`
  const played = games.finished + games.aborted
  const count =
    played === total
      ? countOf(games.finished, 'game')
      : `${formatNumber(games.finished)} of ${formatNumber(total)} games`
  const aborted = games.aborted === 0 ? '' : `, ${formatNumber(games.aborted)} aborted`
  return `${state}. ${count} played${aborted}`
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
