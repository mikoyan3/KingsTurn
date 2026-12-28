import { describe, expect, it } from 'vitest'
import themeCss from '@/index.css?raw'
import { STRONGEST_TINT_PERCENT } from '@/features/experiments'
import { contrastRatio, type Rgb } from '@/test/contrast.ts'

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

/** The contrast ratio of two opaque `#rrggbb` colours. */
function contrast(a: string, b: string): number {
  const channels = (hex: string): Rgb => {
    const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) =>
      Number.parseInt(hex.slice(start, start + 2), 16),
    )
    return [red, green, blue]
  }
  return contrastRatio(channels(a), channels(b))
}

/** An sRGB colour, each channel 0–1, with its alpha. */
type Rgba = readonly [r: number, g: number, b: number, a: number]

/** `#rrggbb`, `#rrggbbaa` or `oklch(l c h / a%)` as sRGB, the two forms `index.css` writes. */
function parseColour(value: string): Rgba {
  if (value.startsWith('#')) {
    const [r = 0, g = 0, b = 0, a = 255] = [1, 3, 5, 7].map((start) =>
      start < value.length ? Number.parseInt(value.slice(start, start + 2), 16) : 255,
    )
    return [r / 255, g / 255, b / 255, a / 255]
  }
  const match = /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)%)?\s*\)/.exec(value)
  if (!match) throw new Error(`not a colour this test reads: ${value}`)
  // Without `/ a%` the alpha group is empty: an opaque colour.
  const [l, c, h, alpha] = match.slice(1).map((part) => (part ? Number(part) : 100))
  const hue = ((h ?? 0) * Math.PI) / 180
  const [a, b] = [(c ?? 0) * Math.cos(hue), (c ?? 0) * Math.sin(hue)]
  const lightness = l ?? 0
  const lms = [
    lightness + 0.396_337_777_4 * a + 0.215_803_757_3 * b,
    lightness - 0.105_561_345_8 * a - 0.063_854_172_8 * b,
    lightness - 0.089_484_177_5 * a - 1.291_485_548 * b,
  ].map((v) => v ** 3)
  const [L = 0, M = 0, S = 0] = lms
  const linear = [
    4.076_741_662_1 * L - 3.307_711_591_3 * M + 0.230_969_929_2 * S,
    -1.268_438_004_6 * L + 2.609_757_401_1 * M - 0.341_319_396_5 * S,
    -0.004_196_086_3 * L - 0.703_418_614_7 * M + 1.707_614_701 * S,
  ]
  const [r = 0, g = 0, bl = 0] = linear.map((v) => {
    const clamped = Math.min(1, Math.max(0, v))
    return clamped <= 0.003_130_8 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055
  })
  return [r, g, bl, (alpha ?? 100) / 100]
}

/** `top` laid over the opaque `bottom`, as the browser composites (in sRGB). */
function over(top: Rgba, bottom: string): string {
  const [r, g, b] = [0, 1, 2].map((i) => {
    const under = parseColour(bottom)[i] ?? 0
    return Math.round(((top[i] ?? 0) * top[3] + under * (1 - top[3])) * 255)
  })
  return `#${[r, g, b].map((v) => (v ?? 0).toString(16).padStart(2, '0')).join('')}`
}

/** A token's value in a theme: the dark block's own, else the light block's (written once). */
function token(theme: ':root' | '.dark', name: string): string {
  const value = values(theme).get(name) ?? values(':root').get(name)
  if (value === undefined) throw new Error(`no ${name}`)
  return value
}

/**
 * What a glass panel shows behind its content, at the three places that matter for contrast: the
 * plain page and the middle of each glow at full strength (a leaning glow, #263), as `index.css`'s
 * contrast notes measure it.
 */
function panelBackgrounds(theme: ':root' | '.dark'): string[] {
  const page = token(theme, '--background')
  const panel = parseColour(token(theme, '--glass-panel'))
  return [
    page,
    over(parseColour(token(theme, '--glow-start')), page),
    over(parseColour(token(theme, '--glow-end')), page),
  ].map((behind) => over(panel, behind))
}

describe('the solid panel (How it works design 14.1, #308)', () => {
  it.each([':root', '.dark'] as const)('keeps text at 4.5:1 or more in %s', (theme) => {
    const panel = token(theme, '--glass-solid')

    for (const text of ['--foreground', '--muted-foreground', '--primary'])
      expect(contrast(panel, token(theme, text)), text).toBeGreaterThanOrEqual(4.5)
  })
})

describe('the panel over the How it works picture (How it works design 18, #309)', () => {
  /**
   * The picture's worst places for text, already blurred by the glass: a black piece in the light theme, and in
   * the dark one a seam or the point, measured at a grey of about 137.
   */
  const WORST_BEHIND = { ':root': '#000000', '.dark': '#898989' } as const

  const panelIn = (theme: keyof typeof WORST_BEHIND) =>
    over(parseColour(token(theme, '--picture-panel')), WORST_BEHIND[theme])

  it.each([':root', '.dark'] as const)('keeps text at 4.5:1 or more in %s', (theme) => {
    // The orange one: a move the model wrote stands straight on the panel.
    for (const text of ['--foreground', '--muted-foreground', '--data-by'])
      expect(contrast(panelIn(theme), token(theme, text)), text).toBeGreaterThanOrEqual(4.5)
  })

  it.each([':root', '.dark'] as const)(
    'keeps text at 4.5:1 or more in a message on the panel in %s',
    (theme) => {
      const message = over(parseColour(token(theme, '--glass')), panelIn(theme))

      for (const text of [
        '--foreground',
        '--muted-foreground',
        '--data-to',
        '--data-by',
        '--data-ref',
      ])
        expect(contrast(message, token(theme, text)), text).toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each([':root', '.dark'] as const)('has the colour of the solid panel in %s', (theme) => {
    const [solid, picture] = ['--glass-solid', '--picture-panel'].map((name) =>
      parseColour(token(theme, name)).slice(0, 3),
    )
    expect(picture).toEqual(solid)
  })
})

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

// The final check (#264): every colour pair added for Final mix after #251, in both themes, at 4.5:1
// for text and 3:1 for marks (research design §33.13), against the worst place behind it.
describe('contrast of the colours added for Final mix (#264)', () => {
  const THEMES = [':root', '.dark'] as const

  it('keeps the Game viewer’s own text at 4.5:1 on its fills', () => {
    const middle = token(':root', '--scoreboard-middle')
    expect(contrast(token(':root', '--scoreboard-middle-text'), middle)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(token(':root', '--scoreboard-middle-muted'), middle)).toBeGreaterThanOrEqual(
      4.5,
    )
    expect(
      contrast(token(':root', '--lane-piece-text'), token(':root', '--lane-piece')),
    ).toBeGreaterThanOrEqual(4.5)
  })

  it.each(THEMES)('%s: an illegal try (steps and strip) is a 3:1 mark on a panel', (theme) => {
    for (const behind of panelBackgrounds(theme)) {
      expect(contrast(token(theme, '--illegal-try'), behind), behind).toBeGreaterThanOrEqual(3)
    }
  })

  it.each(THEMES)('%s: a changed Tool’s mark is 3:1 on a panel', (theme) => {
    for (const behind of panelBackgrounds(theme)) {
      expect(contrast(token(theme, '--changed-mark'), behind), behind).toBeGreaterThanOrEqual(3)
    }
  })

  it.each(THEMES)('%s: the busiest tool-use cell keeps its number at 4.5:1', (theme) => {
    // The busiest cell is the strongest tint ToolUseHeatmap draws.
    const heatmap = parseColour(token(theme, '--heatmap'))
    for (const behind of panelBackgrounds(theme)) {
      const cell = over([heatmap[0], heatmap[1], heatmap[2], STRONGEST_TINT_PERCENT / 100], behind)
      expect(contrast(token(theme, '--foreground'), cell), cell).toBeGreaterThanOrEqual(4.5)
    }
  })

  it.each(THEMES)('%s: the current Move in the drawer keeps the text at 4.5:1', (theme) => {
    const drawer = over(parseColour(token(theme, '--drawer')), token(theme, '--background'))
    const current = over(parseColour(token(theme, '--move-current')), drawer)
    expect(contrast(token(theme, '--foreground'), current)).toBeGreaterThanOrEqual(4.5)
  })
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
