/**
 * How the chosen Agents played (#223, research design §33.12): the measures Compare sets side by
 * side as Final mix's bar rows, each from the Agent's row on its own Experiment's leaderboard. No
 * Rating: one is fitted within one Experiment, so two from different Experiments share no scale
 * (research design §12, §26).
 */
import type { ExperimentResults } from '@/features/experiments'
import { formatNumber, formatTurnCost } from '@/shared/lib/format.ts'
import type { Choice } from './selection.ts'

type LeaderboardRow = ExperimentResults['leaderboard'][number]

/**
 * A choice with its leaderboard row (`undefined` while its Experiment has no row for it) and the
 * number of its Experiment's finished Games that still await the Referee.
 */
export type PlayedChoice = Readonly<{
  choice: Choice
  row: LeaderboardRow | undefined
  awaitingReferee: number
  /** The ids of the Agents it finished a Game against. */
  opponents: ReadonlySet<string>
}>

/** Each choice with its row on its own Experiment's leaderboard. */
export function playedChoices(
  choices: readonly Choice[],
  results: ReadonlyMap<string, ExperimentResults>,
): PlayedChoice[] {
  return choices.map((choice) => {
    const own = results.get(choice.experiment.id)
    return {
      choice,
      row: own?.leaderboard.find(({ agent }) => agent.id === choice.agent.id),
      awaitingReferee: own?.games_awaiting_evaluation ?? 0,
      opponents: new Set(
        own?.head_to_head
          .filter(({ agent_id }) => agent_id === choice.agent.id)
          .map(({ opponent_id }) => opponent_id),
      ),
    }
  })
}

/**
 * A shown value with the number its bar is drawn from, or why there is none: a missing number is
 * never shown as zero.
 */
export type Shown = Readonly<{ text: string; value: number }> | Readonly<{ missing: string }>

export type Measure = Readonly<{
  label: string
  /** The plain words at the start of `label` that replace a glossary term, and that term (§33.3). */
  term?: Readonly<{ words: string; exact: string }>
  /** The value a full bar stands for; without it, the largest value shown. */
  full?: number
  show: (played: PlayedChoice) => Shown
}>

const NOT_MEASURED: Shown = { missing: 'not measured' }

function shownNumber(
  value: number | null | undefined,
  format: (value: number) => string,
  missing: Shown = NOT_MEASURED,
): Shown {
  return value === null || value === undefined ? missing : { text: format(value), value }
}

/** Why a number the Referee gives is missing: its Games still await it, or there are none. */
function unjudged({ row, awaitingReferee }: PlayedChoice): Shown {
  return row && row.games > 0 && awaitingReferee > 0 ? { missing: 'not judged yet' } : NOT_MEASURED
}

const oneDecimal = (value: number) =>
  value.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** The share of judged Moves that were best or great; `null` before a Move is judged. */
function bestOrGreatShare({ move_classes }: LeaderboardRow): number | null {
  const judged = Object.values(move_classes).reduce((sum, count) => sum + count, 0)
  if (judged === 0) return null
  return (100 * ((move_classes.best ?? 0) + (move_classes.great ?? 0))) / judged
}

/** Model time in a Turn: milliseconds below a second, then seconds to one decimal. */
function duration(ms: number): string {
  const whole = Math.round(ms)
  return whole < 1000 ? `${String(whole)} ms` : `${oneDecimal(ms / 1000)} s`
}

export const MEASURES: readonly Measure[] = [
  { label: 'Finished games', show: ({ row }) => shownNumber(row?.games ?? 0, formatNumber) },
  {
    label: 'Accuracy',
    full: 100,
    show: (played) => shownNumber(played.row?.accuracy, oneDecimal, unjudged(played)),
  },
  {
    label: 'Best or great moves',
    full: 100,
    show: (played) =>
      shownNumber(
        played.row && bestOrGreatShare(played.row),
        (share) => `${oneDecimal(share)}%`,
        unjudged(played),
      ),
  },
  {
    label: 'Illegal moves tried, per 100 turns',
    term: { words: 'Illegal moves tried', exact: 'Illegal move attempt' },
    show: ({ row }) => shownNumber(row?.illegal_move_attempts_per_100_turns, oneDecimal),
  },
  // The model time of a Turn, which ends in the move it chose.
  {
    label: 'Average time per move',
    show: ({ row }) => shownNumber(row?.latency_per_turn_ms, duration),
  },
  {
    label: 'Cost per move',
    show: ({ row }: PlayedChoice): Shown => {
      if (!row || row.turns === 0) return NOT_MEASURED
      // The API sends `null` when a model call has no price: an incomplete sum is not a cost.
      if (row.cost_per_move_usd === null) return { missing: 'price not known' }
      const cost = Number(row.cost_per_move_usd)
      return { text: formatTurnCost(cost), value: cost }
    },
  },
]

/** How long a bar is, as a share of the full width, for `shown` among every value of its measure. */
export function barShare(measure: Measure, shown: Shown, all: readonly Shown[]): number | null {
  if (!('value' in shown)) return null
  const full = measure.full ?? Math.max(...all.map((other) => ('value' in other ? other.value : 0)))
  return full > 0 ? Math.min(1, shown.value / full) : 0
}
