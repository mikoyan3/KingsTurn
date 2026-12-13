/**
 * How the chosen Agents played (#223): the measures Compare sets side by side, each from the Agent's
 * row on its own Experiment's leaderboard. No Rating: one is fitted within one Experiment, so two
 * from different Experiments share no scale (research design §12, §26).
 */
import type { ExperimentResults } from '@/features/experiments'
import { formatNumber, formatTurnCost } from '@/shared/lib/format.ts'
import type { Choice } from './selection.ts'

export type LeaderboardRow = ExperimentResults['leaderboard'][number]

/** A choice with its leaderboard row; `undefined` while its Experiment has no row for it. */
export type PlayedChoice = Readonly<{ choice: Choice; row: LeaderboardRow | undefined }>

/** Each choice with its row on its own Experiment's leaderboard. */
export function playedChoices(
  choices: readonly Choice[],
  results: ReadonlyMap<string, ExperimentResults>,
): PlayedChoice[] {
  return choices.map((choice) => ({
    choice,
    row: results
      .get(choice.experiment.id)
      ?.leaderboard.find(({ agent }) => agent.id === choice.agent.id),
  }))
}

/** A shown value, or why there is none: a missing number is never shown as zero. */
export type Shown = Readonly<{ text: string }> | Readonly<{ missing: string }>

export type Measure = Readonly<{ label: string; show: (played: PlayedChoice) => Shown }>

const NOT_MEASURED: Shown = { missing: 'not measured' }

function number(value: number | null | undefined, format: (value: number) => string): Shown {
  return value === null || value === undefined ? NOT_MEASURED : { text: format(value) }
}

const oneDecimal = (value: number) =>
  value.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** The share of judged Moves that were best or great; `null` before a Move is judged. */
export function bestOrGreatShare({ move_classes }: LeaderboardRow): number | null {
  const judged = Object.values(move_classes).reduce((sum, count) => sum + count, 0)
  if (judged === 0) return null
  return (100 * ((move_classes.best ?? 0) + (move_classes.great ?? 0))) / judged
}

/** Model time in a Turn: milliseconds below a second, then seconds to one decimal. */
function duration(ms: number): string {
  return ms < 1000 ? `${String(Math.round(ms))} ms` : `${oneDecimal(ms / 1000)} s`
}

export const MEASURES: readonly Measure[] = [
  { label: 'Finished Games', show: ({ row }) => ({ text: formatNumber(row?.games ?? 0) }) },
  { label: 'Accuracy', show: ({ row }) => number(row?.accuracy, oneDecimal) },
  {
    label: 'Best or great moves',
    show: ({ row }) => number(row && bestOrGreatShare(row), (share) => `${oneDecimal(share)}%`),
  },
  {
    label: 'Illegal move attempts per 100 Turns',
    show: ({ row }) => number(row?.illegal_move_attempts_per_100_turns, oneDecimal),
  },
  { label: 'Model time per Turn', show: ({ row }) => number(row?.latency_per_turn_ms, duration) },
  {
    label: 'Cost per Move',
    show: ({ row }) => {
      if (!row || row.turns === 0) return NOT_MEASURED
      // The API sends `null` when a model call has no price: an incomplete sum is not a cost.
      return row.cost_per_move_usd === null
        ? { missing: 'price not known' }
        : { text: formatTurnCost(Number(row.cost_per_move_usd)) }
    },
  },
]
