// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The pieces that are built (design 8, 9): where each stands, and how visible it is at a moment.
import type * as THREE from 'three'
import type { How, WholeId } from '../tour.ts'
import { WHOLE_IDS } from '../tour.ts'
import type { Look } from './colours.ts'
import { PLACES } from './framings.ts'
import { between, ends, progress, type Tween } from './motion.ts'
import { Piece } from './piece.ts'
import { SHAPES } from './profiles.ts'

/** A piece comes and goes by a plain opacity fade of 0.6 s (design 9). */
const FADE_SECONDS = 0.6

/** A built piece, with how visible it is. */
interface Built {
  piece: Piece
  opacity: Tween<number> | null
  /** Its opacity while nothing moves it. */
  resting: number
}

/**
 * When a piece starts to fade in or out (design 11.3): on the way to the next piece it appears from
 * 1.0 and the old one goes from 3.4; settling to a step, everything is in its final state by 1.4.
 */
function fadeDelay(how: Exclude<How, 'jump'>, appearing: boolean): number {
  if (how === 'travel') return appearing ? 1 : 3.4
  return appearing ? 0.8 : 0
}

function opacityAt(built: Built, seconds: number): number {
  if (built.opacity === null) return built.resting
  return between(built.opacity.from, built.opacity.to, progress(built.opacity, seconds))
}

export class BuiltPieces {
  private readonly pieces = new Map<WholeId, Built>()

  /** Builds the pieces that have a shape, only the Queen so far. None is drawn until shown. */
  constructor(scene: THREE.Scene) {
    for (const whole of WHOLE_IDS) {
      const shape = SHAPES[whole]
      if (shape === undefined) continue
      const place = PLACES[whole]
      // Each entry gate faces the piece its channel comes from (design 8.3).
      const entries = shape.entriesFrom.map((from) => ({
        x: PLACES[from].x - place.x,
        z: PLACES[from].z - place.z,
      }))
      const piece = new Piece({ shape, entries })
      piece.group.position.set(place.x, 0, place.z)
      piece.setOpacity(0)
      scene.add(piece.group)
      this.pieces.set(whole, { piece, opacity: null, resting: 0 })
    }
  }

  /** When the last fade is over, on the scene's clock; `-Infinity` while none runs. */
  get ends(): number {
    return Math.max(-Infinity, ...[...this.pieces.values()].map((built) => ends(built.opacity)))
  }

  setLook(look: Look): void {
    for (const { piece } of this.pieces.values()) piece.setLook(look)
  }

  /**
   * Only the piece of the step is drawn; the others fade away or stay away (design 9). A fade still
   * under way jumps to its end before Next starts the following step, and before a step that is
   * shown at once (design 5, 11.3); Previous and the map ease on from where things are.
   */
  show(whole: WholeId, how: How, clock: number): void {
    if (how !== 'settle') this.finish()
    for (const [id, built] of this.pieces) {
      const target = id === whole ? 1 : 0
      const opacity = opacityAt(built, clock)
      const headingTo = built.opacity?.to ?? built.resting
      if (target === headingTo) continue
      if (how === 'jump') {
        built.opacity = null
        built.resting = target
        continue
      }
      const appearing = target > opacity
      built.opacity = {
        from: opacity,
        to: target,
        start: clock + fadeDelay(how, appearing),
        duration: FADE_SECONDS,
      }
    }
  }

  /** Every fade under way is at its end at once. */
  finish(): void {
    for (const built of this.pieces.values()) {
      if (built.opacity === null) continue
      built.resting = built.opacity.to
      built.opacity = null
    }
  }

  /** How visible the piece of `whole` is at `clock`, or `undefined` if it is not built. */
  opacityOf(whole: WholeId, clock: number): number | undefined {
    const built = this.pieces.get(whole)
    return built === undefined ? undefined : opacityAt(built, clock)
  }

  /** Sets every piece as it is at `clock`, and says where the most visible one stands. */
  draw(clock: number): { x: number; z: number; opacity: number } | null {
    let strongest: { x: number; z: number; opacity: number } | null = null
    for (const [whole, built] of this.pieces) {
      const opacity = opacityAt(built, clock)
      if (built.opacity !== null && clock >= ends(built.opacity)) {
        built.resting = built.opacity.to
        built.opacity = null
      }
      built.piece.setOpacity(opacity)
      if (strongest === null || opacity > strongest.opacity) {
        const { x, z } = PLACES[whole]
        strongest = { x, z, opacity }
      }
    }
    return strongest
  }

  /** Frees the textures; the scene frees the geometries and materials with everything else. */
  dispose(): void {
    for (const { piece } of this.pieces.values()) piece.dispose()
  }
}
