import { describe, expect, it } from 'vitest'
import themeCss from '@/index.css?raw'

/** The variables a theme block of `index.css` defines (`:root` is light, `.dark` dark). */
function variables(selector: ':root' | '.dark'): string[] {
  return [...values(selector).keys()]
}

/** Each variable of a theme block with its value as written. */
function values(selector: ':root' | '.dark'): Map<string, string> {
  const escaped = selector.replace('.', '\\.')
  const block = new RegExp(`^${escaped}[^{]*\\{([^}]*)\\}`, 'm').exec(themeCss)?.[1] ?? ''
  return new Map(
    [...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name = '', value = '']) => [
      name,
      value.trim().toLowerCase(),
    ]),
  )
}

/** WCAG 2.1 relative luminance of an opaque `#rrggbb` colour. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255)
  const [r = 0, g = 0, b = 0] = channels.map((c) =>
    c <= 0.039_28 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

/** The Model fills of research design §33.5: a fill and its text, then a second Agent's. */
const MODEL_FILLS = {
  gpt: ['#3f63e0', '#ffffff', '#8ca1ec', '#141833'],
  llama: ['#f97316', '#141833', '#fbb27e', '#141833'],
  oss: ['#00a888', '#141833', '#7ee0c8', '#141833'],
  other: ['#8a8fb0', '#141833', '#c3c6dc', '#141833'],
} as const

describe('Model fills (research design §33.5)', () => {
  it.each(Object.entries(MODEL_FILLS))(
    'give %s a solid fill, its text, a tint fill and its text, written once for both themes',
    (model, [fill, text, tintFill, tintText]) => {
      const light = values(':root')
      const dark = values('.dark')
      const tokens = {
        [`--model-${model}-fill`]: fill,
        [`--model-${model}-fill-text`]: text,
        [`--model-${model}-tint-fill`]: tintFill,
        [`--model-${model}-tint-fill-text`]: tintText,
      }

      for (const [name, value] of Object.entries(tokens)) {
        expect(light.get(name), name).toBe(value)
        expect(dark.has(name), `${name} is the same in dark`).toBe(false)
      }
    },
  )

  it.each(Object.entries(MODEL_FILLS))(
    'keep the text on %s fills at 4.5:1 or more',
    (_model, [fill, text, tintFill, tintText]) => {
      expect(contrast(fill, text)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(tintFill, tintText)).toBeGreaterThanOrEqual(4.5)
    },
  )
})

describe('Final mix controls (research design §33.4, §33.13)', () => {
  // The dark values are Final mix's own (docs/reviews/2026-12-13-final-mix-diff.md, T, S, B).
  const DARK = {
    '--focus': '#ffffff',
    '--glass-panel': '#ffffff12',
    '--panel-border': '#ffffff26',
    '--panel-hover': '#ffffff1e',
    '--panel-hover-border': '#ffffff50',
    '--nav-hover': '#ffffff14',
    '--nav-current': '#f9731638',
    '--nav-current-ring': '#f97316a0',
    '--button-primary': '#f9731633',
    '--button-primary-border': '#f9731690',
    '--button-primary-hover': '#f9731655',
    '--button-secondary': '#ffffff14',
    '--button-secondary-border': '#ffffff30',
    '--button-secondary-hover': '#ffffff28',
    '--button-selected': '#ffffff38',
    '--switch-on': '#c9560a',
    '--switch-off': '#ffffff30',
    '--switch-knob': '#ffffff',
    '--field': '#0e122b90',
    '--field-border': '#ffffff30',
    '--warning': '#f9731626',
    '--warning-border': '#f9731680',
    '--toast': '#2b3269',
    '--toast-border': '#ffffff40',
  }
  // The light theme maps Final mix's parts onto product design §11.1 (research design §33.13).
  const LIGHT = {
    '--focus': '#141833',
    '--nav-current': '#ffffff',
    '--nav-current-ring': '#b9400c',
    '--button-primary': '#ffffff',
    '--button-selected': '#ffffff',
    '--switch-on': '#b9400c',
    '--switch-knob': '#ffffff',
    '--warning-border': '#b9400c',
  }

  it.each(Object.entries(DARK))('dark: %s is %s', (name, value) => {
    expect(values('.dark').get(name)).toBe(value)
  })

  it.each(Object.entries(LIGHT))('light: %s is %s', (name, value) => {
    expect(values(':root').get(name)).toBe(value)
  })

  it('define every control token in light too', () => {
    expect(variables(':root')).toEqual(expect.arrayContaining(Object.keys(DARK)))
  })
})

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
      '--board-square-light',
      '--board-square-dark',
      '--board-illegal-try',
      '--board-piece-white',
      '--board-piece-black',
      '--board-best-arrow',
      // The Game viewer's own colours (#254): marks on fills or white, not on the page.
      '--illegal-try',
      '--lane-piece',
      '--lane-piece-text',
      '--scoreboard-middle',
      '--scoreboard-middle-text',
      '--scoreboard-middle-muted',
      '--move-dot',
      // The drawer's current Move (#255): Final mix's orange, the foreground readable on it in both.
      '--move-current',
    ])
    const dark = new Set(variables('.dark'))

    // The Model fills carry their own contrast, so they are the same in both themes too (§33.5).
    const isModelFill = (name: string) => /^--model-\w+-(tint-)?fill/.test(name)

    const missing = variables(':root').filter(
      (name) => !dark.has(name) && !sharedByBoth.has(name) && !isModelFill(name),
    )

    expect(missing).toEqual([])
  })
})
