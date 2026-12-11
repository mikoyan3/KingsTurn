/**
 * Each Lineup Model keeps one colour everywhere (product design §11): gpt-4.1-mini blue, Llama
 * orange, gpt-oss teal. Colour follows the Model, not the side, because Agents swap sides within a
 * Game pair. A second Agent of the same Model gets a lighter tint of it, and always shows its
 * Harness version's name too, so colour is never the only cue.
 *
 * The values are theme tokens in `src/index.css` (`--model-<key>` and `--model-<key>-tint`),
 * checked there for colour blindness and contrast in both themes.
 */

export type ModelShade = 'base' | 'tint'

/** Lineup deployments → token key. A Model outside the Lineup is drawn in a neutral grey. */
const MODEL_KEYS: Readonly<Record<string, string>> = {
  'gpt-4.1-mini': 'gpt',
  'Llama-3.3-70B-Instruct': 'llama',
  'gpt-oss-120b': 'oss',
}

/** The colour of `model` (a Lineup deployment name) as a CSS value, e.g. `var(--model-gpt)`. */
export function modelColour(model: string, shade: ModelShade = 'base'): string {
  const key = MODEL_KEYS[model] ?? 'other'
  return `var(--model-${key}${shade === 'tint' ? '-tint' : ''})`
}

/**
 * One colour per Agent, given each Agent's Model in display order: the first Agent of a Model gets
 * its colour, every later one the tint.
 */
export function agentColours(models: readonly string[]): string[] {
  const seen = new Set<string>()
  return models.map((model) => {
    const shade: ModelShade = seen.has(model) ? 'tint' : 'base'
    seen.add(model)
    return modelColour(model, shade)
  })
}
