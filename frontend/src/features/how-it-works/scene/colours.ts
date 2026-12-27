// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The scene's colours and light (design 13): the accepted look of the prototype. Both themes are
// designed on their own: dark is light on deep purple-blue, light is ink on off-white without any
// glow. The app's rule "tokens only, no raw colours" holds for the React parts; the scene keeps its
// colours here, in one file (design 17.3).
import type { MoveClass } from '@/shared/api/contract.ts'
import type { Theme } from '@/shared/lib/theme.ts'
import type { Colour } from '../tour.ts'

export interface Look {
  sky: {
    top: string
    middle: string
    bottom: string
    /** The blue glow at the top left and the warm glow at the bottom right, with their strengths. */
    glowStart: string
    glowStartStrength: number
    glowEnd: string
    glowEndStrength: number
  }
  fog: { colour: string; density: number }
  /** Only light sources bloom; the threshold of 1.1 keeps text and plates out of it. */
  bloom: { on: boolean; strength: number; radius: number; threshold: number }
  key: { colour: string; intensity: number }
  rimLeft: { colour: string; intensity: number }
  rimRight: { colour: string; intensity: number }
  /** How much stronger the key light and both rims are in the view of all six pieces. */
  overviewLight: number
  /** Light from all sides: the environment, and the sky/ground light. */
  environment: number
  hemisphere: { sky: string; ground: string; intensity: number }
  /** The ground, its pool of light under a piece (in the seams' colour) and the contact shadow. */
  ground: { colour: string; opacity: number; pool: number; shadow: number }
  /** Matte black in both themes, no polish (design 8.2). */
  piece: {
    colour: string
    roughness: number
    sheen: number
    sheenColour: string
    sheenRoughness: number
  }
  /** The faces of the cuts, dark with fine, weakly lit rings. */
  cut: { colour: string; roughness: number }
  /**
   * The thin ring of light in every cut: its colour, times its intensity. As the point passes it
   * flares: so much brighter than the point's colour, and so many times as high. Once the King is awake,
   * his are so much brighter than the referee's colour.
   */
  seam: {
    colour: string
    intensity: number
    flare: { glow: number; height: number }
    awakeGlow: number
  }
  /** The colours of what the point carries, for the point, the channels and the gates (design 6). */
  carried: Readonly<Record<Colour, string>>
  /** A channel: light in the dark theme, with brighter pulses in it, and ink in the light one. */
  channel: { opacity: number; glows: boolean }
  /** How much brighter than its colour a gate glows: bloom catches it in the dark theme only. */
  gateGlow: number
  /** The dark plug inside an entry gate. */
  gatePlug: string
  /** A token on a ribbon: blue on its way to the model, orange written by it. Plain, no glow. */
  chip: { blue: ChipLook; orange: ChipLook }
  /** The badge of a move class on a plate: the app's own colours (`--move-*` and `--on-move-*`, design 13). */
  moveClasses: Readonly<Record<MoveClass, BadgeLook>>
  /** A plate with words, and the shades of the numbers on the weights station's (design 12.2). */
  plate: {
    fill: string
    edge: string
    /** The thin line between two rows. */
    line: string
    text: string
    muted: string
    lowest: string
    highest: string
    /** The frame around the numbers being worked on. */
    mark: string
    /** What holds, behind a white tick, and what is ruled out. */
    yes: string
    no: string
  }
  /**
   * The point (design 11.1): how far its ball leans to white, how much brighter than their colour its
   * parts are, their sizes, and the strength of its own light. In the dark theme it adds light to
   * what is behind it; in the light one it is ink.
   */
  point: {
    ball: { whiteness: number; glow: number; size: number }
    halo: { glow: number; opacity: number; size: number }
    trail: { glow: number; opacity: number }
    light: number
    additive: boolean
  }
  dust: { colour: string; opacity: number; additive: boolean }
  film: { grain: number; vignette: number; vignetteColour: string; fringe: number }
}

/** The board on a plate, the same in both themes: the app's own squares, and the pieces on them. */
export const BOARD = {
  light: '#aab4ea',
  dark: '#4c5aa8',
  white: '#ffffff',
  black: '#141833',
  /** The thin edge of a black piece; a white one has the black. */
  blackEdge: '#e8ebf7',
}

/** The line of a tick or a cross on its disc, the same in both themes. */
export const TICK_LINE = '#ffffff'
/** The disc of a cross, and the circle of a try that is used up, the same in both themes. */
export const CROSS_DISC = '#d93a3a'

export interface ChipLook {
  fill: string
  edge: string
  text: string
}

interface BadgeLook {
  fill: string
  text: string
}

/** The classes whose badge is the same in both themes: all but Good. */
const MOVE_CLASS_BADGES = {
  great: { fill: '#2e8a6a', text: '#0b0d1a' },
  best: { fill: '#7cc1a6', text: '#0b0d1a' },
  inaccuracy: { fill: '#e89a78', text: '#0b0d1a' },
  mistake: { fill: '#d96a4c', text: '#0b0d1a' },
  blunder: { fill: '#b03a2a', text: '#ffffff' },
}

export const LOOKS: Readonly<Record<Theme, Look>> = {
  dark: {
    sky: {
      top: '#090b1e',
      middle: '#11142c',
      bottom: '#0a0c20',
      glowStart: '#27307c',
      glowStartStrength: 0.45,
      glowEnd: '#7a3c17',
      glowEndStrength: 0.2,
    },
    fog: { colour: '#10132a', density: 0.012 },
    bloom: { on: true, strength: 0.6, radius: 0.42, threshold: 1.1 },
    key: { colour: '#fff3e6', intensity: 2.8 },
    rimLeft: { colour: '#7d95ff', intensity: 3.4 },
    rimRight: { colour: '#ff9450', intensity: 2.6 },
    overviewLight: 1.7,
    environment: 0.12,
    hemisphere: { sky: '#232a52', ground: '#07080d', intensity: 0.18 },
    ground: { colour: '#161a3a', opacity: 0.5, pool: 0.35, shadow: 0.6 },
    piece: {
      colour: '#1d1e24',
      roughness: 0.9,
      sheen: 0.3,
      sheenColour: '#5d6273',
      sheenRoughness: 0.75,
    },
    cut: { colour: '#0b0c11', roughness: 0.5 },
    seam: { colour: '#d7e0ff', intensity: 2.3, flare: { glow: 6, height: 2.6 }, awakeGlow: 4 },
    carried: { blue: '#6f8cff', orange: '#ff7a1f', green: '#3fcf8e' },
    channel: { opacity: 0.95, glows: true },
    gateGlow: 4,
    gatePlug: '#0b0c12',
    chip: {
      blue: { fill: '#1b2350', edge: '#6f8cff', text: '#ffffff' },
      orange: { fill: '#3a1d1f', edge: '#f97316', text: '#ffffff' },
    },
    moveClasses: { ...MOVE_CLASS_BADGES, good: { fill: '#4a4f6a', text: '#ffffff' } },
    plate: {
      fill: '#161b3d',
      edge: 'rgba(255,255,255,0.22)',
      line: 'rgba(255,255,255,0.16)',
      text: '#ffffff',
      muted: '#c3c8e6',
      lowest: '#1f2550',
      highest: '#8ea4ff',
      mark: '#ffffff',
      yes: '#3fcf8e',
      no: '#ff8a80',
    },
    point: {
      ball: { whiteness: 0.55, glow: 7, size: 1 },
      halo: { glow: 2.2, opacity: 0.95, size: 1.1 },
      trail: { glow: 2.5, opacity: 0.75 },
      light: 3.2,
      additive: true,
    },
    dust: { colour: '#cfd8ff', opacity: 0.22, additive: true },
    film: { grain: 0.045, vignette: 0.62, vignetteColour: '#04050d', fringe: 0.0035 },
  },
  light: {
    sky: {
      top: '#eef0f7',
      middle: '#f6f5f1',
      bottom: '#efe9e1',
      glowStart: '#9fb3f5',
      glowStartStrength: 0.42,
      glowEnd: '#f6c39a',
      glowEndStrength: 0.38,
    },
    fog: { colour: '#efeee9', density: 0.006 },
    bloom: { on: false, strength: 0, radius: 0.4, threshold: 2 },
    key: { colour: '#ffffff', intensity: 2.5 },
    rimLeft: { colour: '#dfe5ff', intensity: 2.2 },
    rimRight: { colour: '#ffe2cc', intensity: 1.8 },
    overviewLight: 1.2,
    environment: 0.3,
    hemisphere: { sky: '#ffffff', ground: '#b9b4aa', intensity: 0.4 },
    ground: { colour: '#e7e5df', opacity: 0.75, pool: 0, shadow: 0.55 },
    piece: {
      colour: '#121317',
      roughness: 0.9,
      sheen: 0.32,
      sheenColour: '#6c7080',
      sheenRoughness: 0.7,
    },
    cut: { colour: '#0e0f13', roughness: 0.48 },
    seam: { colour: '#4a74ff', intensity: 1.15, flare: { glow: 1.5, height: 5 }, awakeGlow: 1.5 },
    carried: { blue: '#2f55d4', orange: '#c4540f', green: '#1f8a5b' },
    channel: { opacity: 0.55, glows: false },
    gateGlow: 1,
    gatePlug: '#0b0c12',
    chip: {
      blue: { fill: '#ffffff', edge: '#3a5fdc', text: '#111114' },
      orange: { fill: '#ffffff', edge: '#c4540f', text: '#111114' },
    },
    moveClasses: { ...MOVE_CLASS_BADGES, good: { fill: '#d9d9de', text: '#0b0d1a' } },
    plate: {
      fill: '#ffffff',
      edge: 'rgba(0,0,0,0.14)',
      line: 'rgba(0,0,0,0.12)',
      text: '#111114',
      muted: '#4a4d5e',
      lowest: '#e9ecf6',
      highest: '#2f55d4',
      mark: '#111114',
      yes: '#1f7a53',
      no: '#d93a3a',
    },
    point: {
      ball: { whiteness: 0, glow: 1, size: 1.3 },
      halo: { glow: 1, opacity: 0.6, size: 1.35 },
      trail: { glow: 1, opacity: 0.5 },
      light: 2.2,
      additive: false,
    },
    dust: { colour: '#3b3d4a', opacity: 0.22, additive: false },
    film: { grain: 0.028, vignette: 0.28, vignetteColour: '#c9c6bd', fringe: 0.0018 },
  },
}
