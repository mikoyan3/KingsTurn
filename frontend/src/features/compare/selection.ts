/**
 * What Compare compares (#223, research design §26): a choice is an Agent in one Experiment,
 * because its results are computed per Experiment. The choices live in the address as repeated
 * `agent=<experiment id>.<agent id>` parameters, so a comparison can be returned to.
 */
import type { Experiment } from '@/features/experiments'
import { agentColour } from '@/shared/lib/modelColours.ts'
import { agentName, modelShortName } from '@/shared/lib/modelNames.ts'

/** The fewest and the most Agents compared at once. */
export const MIN_CHOICES = 2
export const MAX_CHOICES = 4

/** The address parameter that names one choice. */
export const CHOICE_PARAM = 'agent'

export type Agent = Experiment['agents'][number]

/** An Agent in one Experiment; `key` names it in the address. */
export type Choice = Readonly<{ key: string; experiment: Experiment; agent: Agent }>

/** The address value of the Agent `agentId` in the Experiment `experimentId`. */
export function choiceKey(experimentId: string, agentId: string): string {
  return `${experimentId}.${agentId}`
}

/** What the address asks for: the choices found, in its order, and the values that name none. */
export function readChoices(
  keys: readonly string[],
  experiments: readonly Experiment[],
): { choices: Choice[]; unknown: string[] } {
  const choices: Choice[] = []
  const unknown: string[] = []
  for (const key of new Set(keys)) {
    const found = findChoice(key, experiments)
    if (found) choices.push(found)
    else unknown.push(key)
  }
  return { choices, unknown }
}

function findChoice(key: string, experiments: readonly Experiment[]): Choice | undefined {
  const [experimentId, agentId, ...rest] = key.split('.')
  if (rest.length > 0) return undefined
  const experiment = experiments.find(({ id }) => id === experimentId)
  const agent = experiment?.agents.find(({ id }) => id === agentId)
  return experiment && agent ? { key, experiment, agent } : undefined
}

/**
 * A choice's colour: its Model's, or the lighter tint for a later choice of the same Model. The
 * same Agent in two Experiments is two choices, so the key, not the Agent's id, tells them apart.
 */
export function choiceColour(choice: Choice, choices: readonly Choice[]): string {
  const asAgent = ({ key, agent }: Choice) => ({ id: key, model: agent.model })
  return agentColour(asAgent(choice), choices.map(asAgent))
}

/** An Agent as the screens show it: its Model and its setup (product design §11). */
export function agentLabel(agent: Agent): string {
  return agentName(agent, agent.harness_version.name)
}

/** An Agent as Final mix names a choice: "short name, setup" ("GPT, native-bare-v2", §33.6). */
export function shortLabel(agent: Agent): string {
  return `${modelShortName(agent)}, ${agent.harness_version.name}`
}

/**
 * A choice as the page names it outside the buttons: its short label, with its Experiment only when
 * another choice would read the same (research design §33.21).
 */
export function choiceLabel(choice: Choice, choices: readonly Choice[]): string {
  const label = shortLabel(choice.agent)
  const same = choices.some(({ key, agent }) => key !== choice.key && shortLabel(agent) === label)
  return same ? `${label} in ${choice.experiment.name}` : label
}
