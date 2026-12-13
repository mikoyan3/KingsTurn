/**
 * What to keep in mind when reading a comparison (#223, research design §26): an Agent with few
 * finished Games, whose numbers can still move a lot.
 */
import { FEW_GAMES } from '@/features/experiments'
import type { PlayedChoice } from './play.ts'
import { agentLabel } from './selection.ts'

/** The cautions for `played`, in words; empty when there is nothing to be careful about. */
export function cautions(played: readonly PlayedChoice[]): string[] {
  return played.flatMap(({ choice, row }) => {
    const games = row?.games ?? 0
    if (games >= FEW_GAMES) return []
    const name = `${agentLabel(choice.agent)} in ${choice.experiment.name}`
    if (games === 0) return [`${name} has no finished Game yet, so it has no numbers to compare.`]
    const count = games === 1 ? '1 Game' : `${String(games)} Games`
    return [`${name} has finished only ${count}, so its numbers can still change a lot.`]
  })
}
