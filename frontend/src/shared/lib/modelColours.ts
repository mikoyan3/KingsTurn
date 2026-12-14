/**
 * Each Lineup Model has one colour everywhere, never a side colour, because Agents swap sides
 * within a Game pair (product design §11). The colours are theme tokens in `src/index.css`; this
 * is the one place that maps a Model to its token.
 */
export type ModelColourKey = 'gpt' | 'llama' | 'oss' | 'other'

/** The token key of `model`, matched on the Lineup's model ids (backend `domain/lineup.py`). */
export function modelColourKey(model: string): ModelColourKey {
  if (model.startsWith('gpt-oss')) return 'oss'
  if (model.startsWith('gpt-4.1-mini')) return 'gpt'
  if (model.toLowerCase().startsWith('llama')) return 'llama'
  return 'other'
}

/**
 * The CSS colour of an Agent of `model`, as a `var(...)`. `tint` is for the second Agent of the
 * same Model, which gets the lighter tint; always show the Agent's name beside it, because the
 * light-theme tints are below 3:1.
 */
export function modelColour(model: string, tint = false): string {
  return `var(--model-${modelColourKey(model)}${tint ? '-tint' : ''})`
}

/**
 * The colour of `agent` beside `others`: its Model's, or the lighter tint unless it is the first
 * of them (by id, so it never changes) with that Model. `others` may include `agent` itself.
 */
export function agentColour(
  agent: Readonly<{ id: string; model: string }>,
  others: readonly Readonly<{ id: string; model: string }>[],
): string {
  return modelColour(agent.model, isSecond(agent, others))
}

/** A solid fill for a large area (scoreboard slabs, badges) and the text colour on it. */
export interface ModelFill {
  readonly fill: string
  readonly text: string
}

/**
 * The solid fill of `agent` beside `others` (research design §33.5): its Model's, or the tint fill
 * for the second Agent of the same Model, as {@link agentColour} chooses. The same in both themes.
 */
export function agentFill(
  agent: Readonly<{ id: string; model: string }>,
  others: readonly Readonly<{ id: string; model: string }>[],
): ModelFill {
  const token = `--model-${modelColourKey(agent.model)}${isSecond(agent, others) ? '-tint' : ''}-fill`
  return { fill: `var(${token})`, text: `var(${token}-text)` }
}

function isSecond(
  agent: Readonly<{ id: string; model: string }>,
  others: readonly Readonly<{ id: string; model: string }>[],
): boolean {
  return others.some(({ id, model }) => model === agent.model && id < agent.id)
}
