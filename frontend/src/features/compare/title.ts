/**
 * The Compare screen's title (#223): its main finding, written by the fixed rules for careful wording
 * (spec #207), never by a Model. It names who plays more accurately, by the gap the verdict and
 * the Experiment's play quality use; below 5 judged Games it says "so far"; while a choice's
 * Accuracy is missing, or when the choices faced different opponents, it is neutral.
 */
import { withCare } from '@/features/experiments'
import { facedDifferentOpponents } from './cautions.ts'
import { EVEN_ACCURACY_GAP } from '@/shared/lib/evenlyMatched.ts'
import type { PlayedChoice } from './play.ts'
import { agentLabel, type Choice } from './selection.ts'
import { modelName } from '@/shared/lib/modelNames.ts'

/** The title while there is no finding to state. */
export const NEUTRAL_TITLE = 'Compare'

export function compareTitle(played: readonly PlayedChoice[]): string {
  const known = played.flatMap((entry) => {
    const accuracy = entry.row?.accuracy
    return accuracy === null || accuracy === undefined ? [] : [{ entry, accuracy }]
  })
  const [first, second] = known.sort((a, b) => b.accuracy - a.accuracy)
  if (!first || !second || known.length < played.length) return NEUTRAL_TITLE
  if (facedDifferentOpponents(played)) return NEUTRAL_TITLE
  // An Experiment does not say whose Games await the Referee, so all of them may be this Agent's.
  const judged = Math.min(
    ...known.map(({ entry }) => (entry.row?.games ?? 0) - entry.awaitingReferee),
  )
  const choices = played.map(({ choice }) => choice)
  const gap = first.accuracy - second.accuracy
  const finding =
    gap < EVEN_ACCURACY_GAP
      ? 'Play is evenly matched'
      : `${shortName(first.entry.choice, choices)} plays ${played.length > 2 ? 'most' : 'more'} accurately`
  return withCare(finding, judged)
}

/**
 * A choice in few words: its Model, with its setup when another choice has that Model, and with its
 * Experiment when another choice also has that setup.
 */
export function shortName(choice: Choice, choices: readonly Choice[]): string {
  const others = choices.filter(({ key }) => key !== choice.key)
  const { model } = choice.agent
  if (!others.some(({ agent }) => agent.model === model)) return modelName(choice.agent)
  const label = agentLabel(choice.agent)
  if (!others.some(({ agent }) => agentLabel(agent) === label)) return label
  return `${label} in ${choice.experiment.name}`
}
