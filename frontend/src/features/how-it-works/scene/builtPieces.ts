// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The six pieces (design 8, 9): where each stands, and how visible and how far open it is at a moment.
import * as THREE from 'three'
import type { Quality } from '../sceneContract.ts'
import { cardOfWhole, WHOLE_IDS, type CardId, type WholeId } from '../tour.ts'
import { channelBetween, CHANNELS } from './channelWays.ts'
import type { Look } from './colours.ts'
import { gateDirection, PLACES } from './framings.ts'
import { gapGlow, GapLights } from './gapLights.ts'
import { AT_ONCE, fade, filmEase, MovingNumber } from './motion.ts'
import { finishesFirst, TIMES, type Movement } from './movement.ts'
import { lightingOf } from './opening.ts'
import { Piece } from './piece.ts'
import { SHAPES } from './profiles.ts'
import { SeamFlares } from './seamFlares.ts'
import { StepColour } from './stepColour.ts'
import type { Resting, Shot } from './views.ts'
import { Waking } from './waking.ts'

/** The label of a piece is gone well before the piece is open: at 1 / 1.6 of the opening. */
const LABEL_FADE = 1.6
/** Between there and not there: drawn with the shaders of a piece that fades. */
const HALF_THERE = 0.5

/** A piece, with how visible it is, how far its slices stand apart, and its label: 0 to 1 each. */
class Built {
  readonly piece: Piece
  readonly opacity = new MovingNumber(0)
  readonly openness = new MovingNumber(0, filmEase)
  /** Whether its label shows, before the label fades with the piece and as it opens. */
  readonly label = new MovingNumber(0)
  /** How far its seams and gates are lit: only the opening sequence begins with them dark. */
  readonly lit = new MovingNumber(1)

  constructor(whole: WholeId, quality: Quality) {
    const shape = SHAPES[whole]
    const entries = shape.entriesFrom.map((from) => {
      const channel = typeof from === 'string' ? channelBetween(from, whole) : null
      // No channel reaches the Pawn's gate: the point starts there, in blue (design 8.3).
      const colour = channel === null ? 'blue' : CHANNELS[channel].colour
      return { direction: gateDirection(whole, from), colour }
    })
    this.piece = new Piece({ shape, entries, quality })
    const { x, z } = PLACES[whole]
    this.piece.group.position.set(x, 0, z)
    this.piece.setOpacity(0)
  }
}

/** Where a piece stands, and how visible it is. */
interface Standing {
  x: number
  z: number
  opacity: number
}

export class BuiltPieces {
  private readonly pieces: Readonly<Record<WholeId, Built>>
  private readonly gapLights: GapLights
  private readonly flares = new SeamFlares()
  private readonly waking: Waking
  /** For which view the labels now on the page are: beside a piece, or under the feet (design 4.5). */
  private labelsFor: Shot = 'piece'
  private readonly colour = new StepColour()
  /** The colour of the step as it was last drawn, for the light in the gaps and the point. */
  readonly stepColour = new THREE.Color()

  /**
   * Builds the pieces. None is drawn until shown. `gameOverAt` is when the game of step 6.0 is over, in
   * seconds from the key press: then the King wakes.
   */
  constructor(
    scene: THREE.Scene,
    { gameOverAt, quality }: { gameOverAt: number; quality: Quality },
  ) {
    this.pieces = {
      position: new Built('position', quality),
      setup: new Built('setup', quality),
      model: new Built('model', quality),
      tools: new Built('tools', quality),
      rules: new Built('rules', quality),
      referee: new Built('referee', quality),
    }
    for (const [, { piece }] of this.all) scene.add(piece.group)
    this.gapLights = new GapLights(scene)
    this.waking = new Waking(gameOverAt)
  }

  private get all(): (readonly [WholeId, Built])[] {
    return WHOLE_IDS.map((whole) => [whole, this.pieces[whole]])
  }

  /** What a click can hit: every piece opens its own card, and its gates the channel's (design 7.2). */
  get parts(): (readonly [THREE.Object3D, CardId])[] {
    return this.all.flatMap(([whole, { piece }]) => [
      [piece.group, cardOfWhole(whole)] as const,
      ...piece.gates.map((gate) => [gate, 'channel'] as const),
    ])
  }

  private get moving(): (MovingNumber | SeamFlares | StepColour | Waking)[] {
    const ofPieces = this.all.flatMap(([, { opacity, openness, label, lit }]) => [
      opacity,
      openness,
      label,
      lit,
    ])
    return [this.flares, this.waking, this.colour, ...ofPieces]
  }

  /** When the last movement is over, on the scene's clock; `-Infinity` while none runs. */
  get ends(): number {
    return Math.max(...this.moving.map((mover) => mover.ends))
  }

  /** How finely the pieces are turned (design 14.1). {@link setLook} comes after it, for the material. */
  setQuality(quality: Quality): void {
    for (const [, { piece }] of this.all) piece.setQuality(quality)
  }

  setLook(look: Look): void {
    for (const [, { piece }] of this.all) piece.setLook(look)
    this.colour.setLook(look)
  }

  /**
   * At rest only the pieces of the view are drawn, closed or open; the others fade away or stay away
   * (design 9), and close as they go. A movement still under way jumps to its end before Next starts the
   * following one, and before a view that is shown at once (design 5, 11.3); Previous, the map and
   * "Look inside" ease on from where things are.
   */
  show(resting: Resting, movement: Movement, clock: number): void {
    const { pieces, open, colour, shot } = resting
    if (finishesFirst(movement)) this.finish()
    this.flares.show(resting, movement, clock)
    this.waking.show(resting, movement, clock)
    const times = TIMES[movement]
    // The page swaps the label beside a piece for those under the feet of two or six: the new ones begin
    // hidden.
    const swapsLabels = shot !== this.labelsFor
    this.labelsFor = shot
    for (const [id, { opacity, openness, label }] of this.all) {
      const isShown = pieces.includes(id)
      fade(opacity, isShown, { clock, comes: times.pieceIn, goes: times.pieceOut })
      // Only a closed piece has a label (design 9).
      const isLabelled = isShown && !open
      if (swapsLabels) label.move(clock, { to: 0, ...AT_ONCE })
      fade(label, isLabelled, { clock, comes: times.labelIn, goes: times.labelOut })
      const apart = isShown && open ? 1 : 0
      if (openness.heading !== apart) openness.move(clock, { to: apart, ...times.slices })
    }
    this.colour.show(colour, clock, times.colour)
  }

  /**
   * In the opening sequence the gates are dark first and the seams faint, and they light up piece by piece
   * (design 15). The King stays dark until he is gone. Called after the sequence's movement was shown.
   */
  lightUp(clock: number): void {
    const { delay, duration } = TIMES.opening.pieceOut
    const gone = { delay: delay + duration, duration: 0 }
    for (const [whole, { lit }] of this.all)
      lit.move(clock, { to: 0, ...AT_ONCE }, { to: 1, ...(lightingOf(whole) ?? gone) })
  }

  /** Every movement under way is at its end at once. */
  finish(): void {
    for (const mover of this.moving) mover.finish()
  }

  /** How visible the piece of `whole` is at `clock`. */
  opacityOf(whole: WholeId, clock: number): number {
    return this.pieces[whole].opacity.at(clock)
  }

  /** How far open the piece of `whole` is at `clock`: 0 closed, 1 open. */
  opennessOf(whole: WholeId, clock: number): number {
    return this.pieces[whole].openness.at(clock)
  }

  /** How far the seams and gates of `whole` are lit at `clock`, from 0 to 1; the King's seams also wait until he wakes. */
  litnessOf(whole: WholeId, clock: number): number {
    return this.pieces[whole].lit.at(clock)
  }

  /** How visible the label of `whole` is at `clock`. */
  labelOpacityOf(whole: WholeId, clock: number): number {
    const { label, opacity, openness } = this.pieces[whole]
    const closed = Math.max(0, 1 - openness.at(clock) * LABEL_FADE)
    return label.at(clock) * opacity.at(clock) * closed
  }

  /**
   * Shows every piece half there until the next {@link draw}, so that the graphics card has what it
   * draws a fading piece with before the first one fades.
   */
  prepare(): void {
    for (const [, { piece }] of this.all) piece.setOpacity(HALF_THERE)
  }

  /** Sets every piece as it is at `clock`, and says where each stands. */
  draw(clock: number): Standing[] {
    this.colour.mix(clock, this.stepColour)
    const all = this.all.map(([whole, { piece, opacity, openness }]) => {
      const shape = SHAPES[whole]
      const { x, z } = PLACES[whole]
      const now = { shape, x, z, opacity: opacity.at(clock), openness: openness.at(clock) }
      piece.setOpacity(now.opacity)
      piece.setOpenness(now.openness)
      const lit = this.litnessOf(whole, clock)
      piece.setGates({ openness: now.openness, lit })
      piece.setSeams(
        shape.cuts.map((_, seam) => ({
          flare: this.flares.at(whole, seam, clock),
          awake: this.waking.at(whole, seam, clock),
          lit,
        })),
      )
      return now
    })
    const [brightest] = all.toSorted((one, other) => gapGlow(other) - gapGlow(one))
    if (brightest !== undefined) this.gapLights.draw(brightest, this.stepColour)
    return all
  }

  /** Frees the textures; the scene frees the geometries and materials with everything else. */
  dispose(): void {
    for (const [, { piece }] of this.all) piece.dispose()
  }
}
