// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The camera's fit rule (design 10.1): a framing names the box the reader must see, and the distance
// follows from the window, so the same table of framings works on every screen. Pure numbers, no
// three.js: the page computes the free area with it and the scene the camera's distance.
import type { Insets } from './sceneContract.ts'

/** A width and a height: of a window in CSS pixels, or of a framing's box in scene units. */
export interface Size {
  width: number
  height: number
}

/** The camera's vertical field of view: 30° (design 10). */
export const FIELD_OF_VIEW = 30

/** What a card must leave between the panel and itself, or the picture stays put (design 7.1). */
const LEAST_ROOM = 360

/** The space on each side of the panel and of a card, in CSS pixels (design 10.1). */
const MARGIN = 28

/**
 * The free area (design 10.1): the window minus the panel and its margins on the left, the top bar
 * and the transport, and on the right the card and its margins while one is open. A card that would
 * leave less than {@link LEAST_ROOM} lies over the picture, which stays where it is (design 7.1).
 */
export function freeArea(window: Size, cardOpen: boolean): Insets {
  const panel = Math.min(420, 0.31 * window.width)
  const without: Insets = { left: MARGIN + panel + MARGIN, right: MARGIN, top: 72, bottom: 118 }
  if (!cardOpen) return without
  const card = Math.min(440, 0.33 * window.width)
  const withCard: Insets = { ...without, right: card + 2 * MARGIN }
  const room = window.width - withCard.left - withCard.right
  return room < LEAST_ROOM ? without : withCard
}

/** The free area in the view of all six (design 10.1): no panel is there, and a card lies over the picture. */
const ALL_SIX_AREA: Insets = { left: 40, right: 40, top: 150, bottom: 130 }

/**
 * The free area of a framing, from the one the page gives (`overview` 0) to that of the view of all six (1),
 * and between the two on the way.
 */
export function areaOf(overview: number, page: Insets): Insets {
  return betweenInsets(page, ALL_SIX_AREA, overview)
}

/** The free area the fraction `t` of the way from one to another. */
export function betweenInsets(from: Insets, to: Insets, t: number): Insets {
  const at = (side: keyof Insets): number => from[side] + (to[side] - from[side]) * t
  return { left: at('left'), right: at('right'), top: at('top'), bottom: at('bottom') }
}

export interface Fit {
  /** CSS pixels per scene unit at the target. */
  scale: number
  /** How far the camera stands from its target. */
  distance: number
  /** Where the target is drawn: the middle of the free area, in CSS pixels. */
  centre: { x: number; y: number }
}

/** The fit rule (design 10.1): the box as large as the free area allows, in its middle. */
export function fit(window: Size, insets: Insets, box: Size): Fit {
  const free = {
    width: Math.max(1, window.width - insets.left - insets.right),
    height: Math.max(1, window.height - insets.top - insets.bottom),
  }
  const scale = Math.min(free.width / box.width, free.height / box.height)
  const halfAngle = ((FIELD_OF_VIEW / 2) * Math.PI) / 180
  return {
    scale,
    distance: window.height / (2 * Math.tan(halfAngle) * scale),
    centre: { x: insets.left + free.width / 2, y: insets.top + free.height / 2 },
  }
}
