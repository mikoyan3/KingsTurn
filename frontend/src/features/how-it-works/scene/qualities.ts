// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// What the two qualities differ in (design 14.1). The page's part, solid panels, is in `index.css`.
import type { Quality } from '../sceneContract.ts'

interface QualitySettings {
  /** The most pixels of the picture for one CSS pixel, along each side. */
  maxPixelRatio: number
  /** Multisampling; 0 is none. */
  samples: number
  /** The side of the shadow map, in pixels; `null` for no shadows between the slices. */
  shadowMap: number | null
  /** The bloom's size as a share of the picture's. */
  bloomScale: number
  /** How many straight sides a turned piece has. */
  latheSegments: number
  /** How many dust motes are drawn. */
  dust: number
  /** Whether the pieces' material has a sheen. */
  hasSheen: boolean
  /** A plate's canvas as a share of the full one, and whether its parts fade in (design 12.1). */
  plate: { scale: number; fades: boolean }
}

export const QUALITIES: Readonly<Record<Quality, QualitySettings>> = {
  full: {
    maxPixelRatio: 2,
    samples: 4,
    shadowMap: 2048,
    bloomScale: 1,
    latheSegments: 180,
    dust: 360,
    hasSheen: true,
    plate: { scale: 1, fades: true },
  },
  light: {
    maxPixelRatio: 1,
    samples: 0,
    shadowMap: null,
    bloomScale: 0.5,
    latheSegments: 72,
    dust: 110,
    hasSheen: false,
    plate: { scale: 0.75, fades: false },
  },
}
