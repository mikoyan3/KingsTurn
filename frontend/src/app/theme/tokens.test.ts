import { describe, expect, it } from 'vitest'
import themeCss from '@/index.css?raw'

/** The variables a theme block of `index.css` defines (`:root` is light, `.dark` dark). */
function variables(selector: ':root' | '.dark'): string[] {
  const escaped = selector.replace('.', '\\.')
  const block = new RegExp(`^${escaped}[^{]*\\{([^}]*)\\}`, 'm').exec(themeCss)?.[1] ?? ''
  return [...block.matchAll(/(--[\w-]+)\s*:/g)].map(([, name = '']) => name)
}

describe('theme tokens', () => {
  it('give every Lineup Model a colour and a lighter tint, in both themes', () => {
    const models = ['gpt', 'llama', 'oss', 'other'].flatMap((model) => [
      `--model-${model}`,
      `--model-${model}-tint`,
    ])

    expect(variables(':root')).toEqual(expect.arrayContaining(models))
    expect(variables('.dark')).toEqual(expect.arrayContaining(models))
  })

  it('define in dark every colour the light theme defines', () => {
    // Tokens that are the same in both themes are written once, in the light block.
    const sharedByBoth = new Set([
      '--radius',
      '--move-great',
      '--move-best',
      '--move-inaccuracy',
      '--move-mistake',
      '--move-blunder',
      '--on-move-great',
      '--on-move-best',
      '--on-move-inaccuracy',
      '--on-move-mistake',
      '--on-move-blunder',
      '--board-last-move',
      '--board-ghost-arrow',
      '--board-best-arrow',
    ])
    const dark = new Set(variables('.dark'))

    const missing = variables(':root').filter((name) => !dark.has(name) && !sharedByBoth.has(name))

    expect(missing).toEqual([])
  })
})
