// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The camera's fit rule (design 10.1, 19.3, seam 3): for every framing of the table and every window
// of design 19.3, with and without a card, the box lies inside the free area and fills it in width
// or in height. A later ticket adds its framings to the table, and this test checks them too.
import { describe, expect, it } from 'vitest'
import { areaOf, fit, freeArea, type Size } from '../fit.ts'
import { WHOLE_IDS } from '../tour.ts'
import { FRAMINGS } from './framings.ts'

const WINDOWS: readonly Size[] = [
  { width: 1024, height: 640 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
]

/** Half a pixel: the box's edges are compared in CSS pixels. */
const PIXEL = 0.5

/** A framing's box is the same at every gap of a piece. */
const FIRST_GAP = 0

/** Each framing of the table, for each whole piece and window, without a card and with one. */
const CASES = Object.entries(FRAMINGS).flatMap(([name, framing]) =>
  WHOLE_IDS.flatMap((whole) =>
    WINDOWS.flatMap((window) =>
      [false, true].map((cardOpen) => {
        const size = `${String(window.width)}×${String(window.height)}`
        const card = cardOpen ? ' with a card' : ''
        const where = `${name} of ${whole} at ${size}${card}`
        return { where, framing, whole, window, cardOpen }
      }),
    ),
  ),
)

describe('the fit rule', () => {
  for (const { where, framing, whole, window, cardOpen } of CASES) {
    it(`puts the box of ${where} inside the free area and fills it`, () => {
      const { box, overview } = framing(whole, FIRST_GAP)
      const insets = areaOf(overview, freeArea(window, cardOpen))
      const { scale, centre } = fit(window, insets, box)

      const drawn = { width: box.width * scale, height: box.height * scale }
      expect(centre.x - drawn.width / 2).toBeGreaterThanOrEqual(insets.left - PIXEL)
      expect(centre.x + drawn.width / 2).toBeLessThanOrEqual(window.width - insets.right + PIXEL)
      expect(centre.y - drawn.height / 2).toBeGreaterThanOrEqual(insets.top - PIXEL)
      expect(centre.y + drawn.height / 2).toBeLessThanOrEqual(window.height - insets.bottom + PIXEL)
      const free = {
        width: window.width - insets.left - insets.right,
        height: window.height - insets.top - insets.bottom,
      }
      const fills =
        Math.abs(drawn.width - free.width) < PIXEL || Math.abs(drawn.height - free.height) < PIXEL
      expect(fills).toBe(true)
    })

    it(`gives the camera a distance that matches the scale, for ${where}`, () => {
      const { scale, distance } = fit(
        window,
        freeArea(window, cardOpen),
        framing(whole, FIRST_GAP).box,
      )

      // Field of view 30°: the window's height shows 2 × tan(15°) × distance units.
      expect(window.height / (2 * Math.tan(Math.PI / 12) * distance)).toBeCloseTo(scale, 6)
    })
  }
})

describe('the framings of the opened Queen', () => {
  // Design 10.2, with the middles of her gaps while open worked out by hand from design 8.1 and 8.3:
  // the slices stand 1.9 apart, so gap 1 is at 0.92 + 0.95, gap 2 at 3.5 + 2.85, gap 3 at 4.12 + 4.75.
  it.each([
    ['tokens', { x: -2.91, y: 1.82, z: 1.18 }],
    ['weights', { x: -2.7, y: 6.23, z: 1.6 }],
    ['writing', { x: -2.41, y: 8.82, z: 1.17 }],
    ['request', { x: -2.7, y: 9.77, z: 0 }],
    // Half her open height: 5.83 and three gaps of 1.9.
    ['inside', { x: -2.7, y: 5.765, z: 0 }],
  ] as const)('%s looks at the work in its gap', (name, { x, y, z }) => {
    const { target } = FRAMINGS[name]('model')

    expect(target.x).toBeCloseTo(x, 6)
    expect(target.y).toBeCloseTo(y, 6)
    expect(target.z).toBeCloseTo(z, 6)
  })
})

describe('the framings of the opened Pawn', () => {
  // Worked out by hand from design 8.1, 8.3 and 12.1: it stands at (−13.5, 2), its slices 2.0 apart, so
  // its gaps are at 0.78 + 1, 1.9 + 3 and 2.35 + 5, and a plate stands 2.1 in front of its axis.
  it.each([
    [0, 1.78],
    [1, 4.9],
    [2, 7.35],
  ])('look at the middle of the plate in gap %i', (gap, y) => {
    const { target } = FRAMINGS.plate('position', gap)

    expect(target.x).toBeCloseTo(-13.5, 6)
    expect(target.y).toBeCloseTo(y, 6)
    expect(target.z).toBeCloseTo(4.1, 6)
  })

  it('look at the middle of the whole piece from "Look inside"', () => {
    // Half its open height: 3.7 and three gaps of 2.0.
    expect(FRAMINGS.inside('position').target.y).toBeCloseTo(4.85, 6)
  })
})

describe('the framings of the opened Bishop', () => {
  // Worked out by hand as the Pawn's: it stands at (−8.1, 0.7) and has four gaps, at 0.8 + 1, 2.2 + 3,
  // 3.4 + 5 and 4.25 + 7.
  it.each([
    [0, 1.8],
    [1, 5.2],
    [2, 8.4],
    [3, 11.25],
  ])('look at the middle of the plate in gap %i', (gap, y) => {
    const { target } = FRAMINGS.plate('setup', gap)

    expect(target.x).toBeCloseTo(-8.1, 6)
    expect(target.y).toBeCloseTo(y, 6)
    expect(target.z).toBeCloseTo(2.8, 6)
  })

  it('look at the middle of the whole piece from "Look inside"', () => {
    // Half its open height: 5.12 and four gaps of 2.0.
    expect(FRAMINGS.inside('setup').target.y).toBeCloseTo(6.56, 6)
  })
})

describe('the framings of the opened Knight', () => {
  // Worked out by hand as the Pawn's: he stands at (2.7, 0), his gaps are at 0.5 + 1, 0.85 + 3 and 1.3 + 5.
  it.each([
    [0, 1.5],
    [1, 3.85],
    [2, 6.3],
  ])('look at the middle of the plate in gap %i', (gap, y) => {
    const { target } = FRAMINGS.plate('tools', gap)

    expect(target.x).toBeCloseTo(2.7, 6)
    expect(target.y).toBeCloseTo(y, 6)
    expect(target.z).toBeCloseTo(2.1, 6)
  })

  it('look at the middle of the whole piece from "Look inside"', () => {
    // Half his open height: 4.75 and three gaps of 2.0.
    expect(FRAMINGS.inside('tools').target.y).toBeCloseTo(5.375, 6)
  })
})

describe('the framings of the opened Rook', () => {
  // Worked out by hand as the Pawn's: he stands at (8.1, 0.7), his gaps are at 0.75 + 1, 1.9 + 3, 3 + 5 and
  // 3.55 + 7.
  it.each([
    [0, 1.75],
    [1, 4.9],
    [2, 8],
    [3, 10.55],
  ])('look at the middle of the plate in gap %i', (gap, y) => {
    const { target } = FRAMINGS.plate('rules', gap)

    expect(target.x).toBeCloseTo(8.1, 6)
    expect(target.y).toBeCloseTo(y, 6)
    expect(target.z).toBeCloseTo(2.8, 6)
  })

  it('look at the middle of the whole piece from "Look inside"', () => {
    // Half his open height: 4.5 and four gaps of 2.0.
    expect(FRAMINGS.inside('rules').target.y).toBeCloseTo(6.25, 6)
  })
})

describe('the framings of the opened King', () => {
  // Worked out by hand as the Pawn's: he stands at (13.5, 2), his gaps are at 0.95 + 1, 3.7 + 3 and 4.15 + 5.
  it.each([
    [0, 1.95],
    [1, 6.7],
    [2, 9.15],
  ])('look at the middle of the plate in gap %i', (gap, y) => {
    const { target } = FRAMINGS.plate('referee', gap)

    expect(target.x).toBeCloseTo(13.5, 6)
    expect(target.y).toBeCloseTo(y, 6)
    expect(target.z).toBeCloseTo(4.1, 6)
  })

  it('look at the middle of the whole piece from "Look inside"', () => {
    // Half his open height: 6.62 and three gaps of 2.0.
    expect(FRAMINGS.inside('referee').target.y).toBeCloseTo(6.31, 6)
  })
})

describe('the framing of the pair', () => {
  it('looks straight at the middle between the Queen and the Knight (design 10.2)', () => {
    expect(FRAMINGS.pair()).toEqual({
      target: { x: 0, y: 3.4, z: 0 },
      box: { width: 9.6, height: 8.6 },
      azimuth: 0,
      polar: 1.48,
      overview: 0,
    })
  })
})

describe('the framing of all six pieces', () => {
  it('looks a little from above at the middle of the row (design 10.2)', () => {
    expect(FRAMINGS.all()).toEqual({
      target: { x: 0, y: 3.2, z: 0.9 },
      box: { width: 31.4, height: 9.4 },
      azimuth: 0,
      polar: 1.42,
      overview: 1,
    })
  })

  it.each([false, true])('has the window without a panel, with a card open: %s', (cardOpen) => {
    // Design 10.1: a card lies over the picture there.
    const area = areaOf(1, freeArea({ width: 1440, height: 900 }, cardOpen))

    expect(area).toEqual({ left: 40, right: 40, top: 150, bottom: 130 })
  })
})

describe('the free area', () => {
  it('is the window minus the panel, the top bar and the transport (design 10.1)', () => {
    // At 1440 wide the panel is min(420, 31vw) = 420px.
    expect(freeArea({ width: 1440, height: 900 }, false)).toEqual({
      left: 476,
      right: 28,
      top: 72,
      bottom: 118,
    })
  })

  it('leaves room for an open card: min(440, 33vw) and its margins', () => {
    expect(freeArea({ width: 1440, height: 900 }, true)).toEqual({
      left: 476,
      right: 496,
      top: 72,
      bottom: 118,
    })
  })

  it('stays as without a card when the card would leave less than 360px (design 7.1)', () => {
    // At 1024 wide the panel and the card leave 1024 − 373.44 − 393.92 ≈ 257px.
    const window = { width: 1024, height: 640 }
    expect(freeArea(window, true)).toEqual(freeArea(window, false))
  })

  it('makes room for the card when 360px are left', () => {
    // At 1366 wide: 1366 − 476 − 496 = 394px.
    const window = { width: 1366, height: 768 }
    expect(freeArea(window, true).right).toBe(496)
  })
})
