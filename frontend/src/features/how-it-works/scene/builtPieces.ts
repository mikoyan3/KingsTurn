// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The pieces that are built (design 8, 9): where each stands, and how visible and how far open it is
// at a moment.
import * as THREE from 'three'
import { cardOfWhole, WHOLE_IDS, type CardId, type WholeId } from '../tour.ts'
import { channelBetween, CHANNELS } from './channelWays.ts'
import type { Look } from './colours.ts'
import { gateDirection, PLACES } from './framings.ts'
import { gapGlow, GapLights } from './gapLights.ts'
import { fade, filmEase, MovingNumber } from './motion.ts'
import { finishesFirst, TIMES, type Movement } from './movement.ts'
import { Piece } from './piece.ts'
import { SHAPES, type PieceShape } from './profiles.ts'
import { SeamFlares } from './seamFlares.ts'
import type { Resting } from './views.ts'

/** The label of a piece is gone well before the piece is open: at 1 / 1.6 of the opening. */
const LABEL_FADE = 1.6
/** Between there and not there: drawn with the shaders of a piece that fades. */
const HALF_THERE = 0.5

/** A built piece, with how visible it is, how far its slices stand apart, and its label: 0 to 1 each. */
interface Built {
  piece: Piece
  shape: PieceShape
  opacity: MovingNumber
  openness: MovingNumber
  /** Whether its label shows, before the label fades with the piece and as it opens. */
  label: MovingNumber
}

/** Where a piece stands, and how visible it is. */
interface Standing {
  x: number
  z: number
  opacity: number
}

export class BuiltPieces {
  private readonly pieces = new Map<WholeId, Built>()
  private readonly gapLights: GapLights
  private readonly flares = new SeamFlares()
  /** Whether the labels now on the page are those under the feet of the pair (design 4.5). */
  private labelsUnderFeet = false
  /** The light in the gaps, from blue (0) to orange (1): the colour of the step (design 8.3). */
  private readonly colour = new MovingNumber(0)
  private readonly blue = new THREE.Color()
  private readonly orange = new THREE.Color()
  /** The colour between the two as it was last drawn, for the light in the gaps and the point. */
  readonly stepColour = new THREE.Color()

  /** Builds the pieces that have a shape. None is drawn until shown. */
  constructor(scene: THREE.Scene) {
    for (const whole of WHOLE_IDS) {
      const shape = SHAPES[whole]
      if (shape === undefined) continue
      const place = PLACES[whole]
      const entries = shape.entriesFrom.map((from) => {
        const channel = typeof from === 'string' ? channelBetween(from, whole) : null
        // No channel reaches the Pawn's gate: the point starts there, in blue (design 8.3).
        const colour = channel === null ? 'blue' : CHANNELS[channel].colour
        return { direction: gateDirection(whole, from), colour }
      })
      const piece = new Piece({ shape, entries })
      piece.group.position.set(place.x, 0, place.z)
      piece.setOpacity(0)
      scene.add(piece.group)
      this.pieces.set(whole, {
        piece,
        shape,
        opacity: new MovingNumber(0),
        openness: new MovingNumber(0, filmEase),
        label: new MovingNumber(0),
      })
    }
    this.gapLights = new GapLights(scene)
  }

  /** What a click can hit: every piece opens its own card, and its gates the channel's (design 7.2). */
  get parts(): (readonly [THREE.Object3D, CardId])[] {
    return [...this.pieces].flatMap(([whole, { piece }]) => [
      [piece.group, cardOfWhole(whole)] as const,
      ...piece.gates.map((gate) => [gate, 'channel'] as const),
    ])
  }

  private get moving(): MovingNumber[] {
    const ofPieces = [...this.pieces.values()].flatMap(({ opacity, openness, label }) => [
      opacity,
      openness,
      label,
    ])
    return [this.colour, ...ofPieces]
  }

  /** When the last movement is over, on the scene's clock; `-Infinity` while none runs. */
  get ends(): number {
    return Math.max(this.flares.ends, ...this.moving.map((number) => number.ends))
  }

  setLook(look: Look): void {
    for (const { piece } of this.pieces.values()) piece.setLook(look)
    this.blue.set(look.carried.blue)
    this.orange.set(look.carried.orange)
  }

  /**
   * At rest only the pieces of the view are drawn, closed or open; the others fade away or stay away
   * (design 9), and close as they go. A movement still under way jumps to its end before Next starts the
   * following one, and before a view that is shown at once (design 5, 11.3); Previous, the map and
   * "Look inside" ease on from where things are.
   */
  show(resting: Resting, movement: Movement, clock: number): void {
    const { pieces, open, colour, roundTrip } = resting
    if (finishesFirst(movement)) this.finish()
    this.flares.show(resting, movement, clock)
    const times = TIMES[movement]
    // The page swaps the label beside a piece for those under the feet: the new ones begin hidden.
    const swapsLabels = roundTrip !== this.labelsUnderFeet
    this.labelsUnderFeet = roundTrip
    for (const [id, { opacity, openness, label }] of this.pieces) {
      const isShown = pieces.includes(id)
      fade(opacity, isShown, { clock, comes: times.pieceIn, goes: times.pieceOut })
      // Only a closed piece has a label (design 9).
      const isLabelled = isShown && !open
      if (swapsLabels) label.move(clock, { to: 0, delay: 0, duration: 0 })
      fade(label, isLabelled, { clock, comes: times.labelIn, goes: times.labelOut })
      const apart = isShown && open ? 1 : 0
      if (openness.heading !== apart) openness.move(clock, { to: apart, ...times.slices })
    }
    const orange = colour === 'orange' ? 1 : 0
    if (this.colour.heading !== orange) this.colour.move(clock, { to: orange, ...times.colour })
  }

  /** Every movement under way is at its end at once. */
  finish(): void {
    this.flares.finish()
    for (const number of this.moving) number.finish()
  }

  /** How visible the piece of `whole` is at `clock`, or `undefined` if it is not built. */
  opacityOf(whole: WholeId, clock: number): number | undefined {
    return this.pieces.get(whole)?.opacity.at(clock)
  }

  /** How far open the piece of `whole` is at `clock`: 0 closed, 1 open, and 0 if it is not built. */
  opennessOf(whole: WholeId, clock: number): number {
    return this.pieces.get(whole)?.openness.at(clock) ?? 0
  }

  /** How visible the label of `whole` is at `clock`, or `undefined` if its piece is not built. */
  labelOpacityOf(whole: WholeId, clock: number): number | undefined {
    const built = this.pieces.get(whole)
    if (built === undefined) return undefined
    const closed = Math.max(0, 1 - built.openness.at(clock) * LABEL_FADE)
    return built.label.at(clock) * built.opacity.at(clock) * closed
  }

  /**
   * Shows every piece half there until the next {@link draw}, so that the graphics card has what it
   * draws a fading piece with before the first one fades.
   */
  prepare(): void {
    for (const { piece } of this.pieces.values()) piece.setOpacity(HALF_THERE)
  }

  /** Sets every piece as it is at `clock`, and says where each stands. */
  draw(clock: number): Standing[] {
    this.stepColour.lerpColors(this.blue, this.orange, this.colour.at(clock))
    const all = [...this.pieces].map(([whole, { piece, shape, opacity, openness }]) => {
      const { x, z } = PLACES[whole]
      const now = { shape, x, z, opacity: opacity.at(clock), openness: openness.at(clock) }
      piece.setOpacity(now.opacity)
      piece.setOpenness(now.openness)
      piece.setFlares(shape.cuts.map((_, seam) => this.flares.at(whole, seam, clock)))
      return now
    })
    const [brightest] = all.toSorted((one, other) => gapGlow(other) - gapGlow(one))
    if (brightest !== undefined) this.gapLights.draw(brightest, this.stepColour)
    return all
  }

  /** Frees the textures; the scene frees the geometries and materials with everything else. */
  dispose(): void {
    for (const { piece } of this.pieces.values()) piece.dispose()
  }
}
