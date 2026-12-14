/**
 * How a Model and an Agent are named on screen (#252, research design §33.6). The names come from
 * the API, which keeps them with the Lineup: there is no second list of them here. A Model outside
 * the Lineup has none and is shown by its deployment name. The short name is served too; the screens
 * that need it (Final mix's tight places and badges, #256–#259) name with it when they are built.
 */

/** A Model as an Agent reference names it: its deployment name and, in the Lineup, its names. */
export interface ModelNaming {
  readonly model: string
  readonly model_display_name: string | null
  readonly model_short_name: string | null
}

/** An Agent reference: its name, made `<deployment> · <AI setup>` when an Experiment made it. */
export interface AgentNaming extends ModelNaming {
  readonly name: string
}

/** The Model's display name ("GPT-4.1 mini"), or its deployment name outside the Lineup. */
export function modelName(ref: ModelNaming): string {
  return ref.model_display_name ?? ref.model
}

/** The Model's short name ("GPT") for tight places, else its display or deployment name. */
export function modelShortName(ref: ModelNaming): string {
  return ref.model_short_name ?? modelName(ref)
}

/**
 * The Agent's AI setup as its name gives it: what follows the deployment name (backend
 * `domain/harness.py`, `agent_name`); `null` for a name of another shape.
 */
export function agentSetup(agent: AgentNaming): string | null {
  const prefix = `${agent.model} · `
  return agent.name.startsWith(prefix) ? agent.name.slice(prefix.length) : null
}

/**
 * The Agent as "display name · setup" ("GPT-4.1 mini · native-bare-v2"): `setup` when the caller
 * knows it, else the one its name gives; a name of another shape is shown as it is.
 */
export function agentName(agent: AgentNaming, setup?: string): string {
  const known = setup ?? agentSetup(agent)
  return known === null ? agent.name : `${modelName(agent)} · ${known}`
}
