/**
 * What to keep in mind when reading a comparison (#223, research design §26): an Agent with few
 * finished Games, whose numbers can still move a lot, and Agents that faced different opponents
 * (Accuracy and the rates depend on whom an Agent played). Opponents are compared as the sets of
 * Agents each choice finished a Game against; an Agent reused across Experiments is the same one.
 */
import { FEW_GAMES } from '@/features/experiments'
import type { PlayedChoice } from './play.ts'
import { agentLabel } from './selection.ts'

/** The cautions for `played`, in words; empty when there is nothing to be careful about. */
export function cautions(played: readonly PlayedChoice[]): string[] {
  return [
    ...fewGames(played),
    ...(facedDifferentOpponents(played)
      ? [
          'They faced different opponents, so a gap between them can come from the opponents rather than from the Agents.',
        ]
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
  return played.flatMap(({ choice, row }) => {
    const games = row?.games ?? 0
    if (games >= FEW_GAMES) return []
    const name = `${agentLabel(choice.agent)} in ${choice.experiment.name}`
    if (games === 0) return [`${name} has no finished Game yet, so it has no numbers to compare.`]
    const count = games === 1 ? '1 Game' : `${String(games)} Games`
    return [`${name} has finished only ${count}, so its numbers can still change a lot.`]
  })
}
