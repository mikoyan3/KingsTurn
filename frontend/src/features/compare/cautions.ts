/**
 * What to keep in mind when reading a comparison (#223, research design §26, §33.12): a choice with
 * few finished Games, whose numbers can still move a lot, and choices that faced different opponents
 * (Accuracy and the rates depend on whom an Agent played). Opponents are compared as the sets of
 * Agents each choice finished a Game against; an Agent reused across Experiments is the same one.
 */
import { FEW_GAMES } from '@/features/experiments'
import { countOf } from '@/shared/lib/format.ts'
import type { PlayedChoice } from './play.ts'
import { choiceLabel } from './selection.ts'

/** The cautions for `played`, as Final mix's warning says them; empty when there are none. */
export function cautions(played: readonly PlayedChoice[]): string[] {
  return [
    ...fewGames(played),
    ...(facedDifferentOpponents(played)
      ? ['These setups faced different opponents, so treat small gaps with care.']
      : []),
  ]
}

/** Whether the choices faced different opponents; the title then states no finding (owner, 2026-12-13). */
export function facedDifferentOpponents(played: readonly PlayedChoice[]): boolean {
  return new Set(played.map((entry) => opponentsOf(entry, played))).size > 1
}

/**
 * The opponents of `entry` as one comparable text. An opponent that is itself one of the choices in
 * the same Experiment counts as "each other": two Agents that played each other met the same
 * Games, and are not warned about for having different opponents.
 */
function opponentsOf(entry: PlayedChoice, played: readonly PlayedChoice[]): string {
  const chosenHere = new Set(
    played
      .filter(({ choice }) => choice.experiment.id === entry.choice.experiment.id)
      .map(({ choice }) => choice.agent.id),
  )
  const names = [...entry.opponents].map((id) => (chosenHere.has(id) ? 'each other' : id))
  return [...new Set(names)].sort().join(' ')
}

function fewGames(played: readonly PlayedChoice[]): string[] {
  const choices = played.map(({ choice }) => choice)
  return played.flatMap(({ choice, row }) => {
    const games = row?.games ?? 0
    if (games >= FEW_GAMES) return []
    const name = choiceLabel(choice, choices)
    if (games === 0) return [`${name} has not finished a game yet.`]
    return [`${name} has played only ${countOf(games, 'game')}.`]
  })
}
