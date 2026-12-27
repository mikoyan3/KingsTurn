// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The plates (design 12.1): every station except the Queen's three is one flat panel in front of its
// gap, whose parts appear in their order. `pawnPlates.ts`, `bishopPlates.ts`, `knightPlates.ts`,
// `rookPlates.ts` and `kingPlates.ts` say what is on each; this module gives each its place, and draws it
// again when something on it changed.
import * as THREE from 'three'
import { PLATE_IDS, type PlateId, type SceneOptions } from '../sceneContract.ts'
import type { WholeId } from '../tour.ts'
import { askingPlate, instructionsPlate, promptPlate, toolsOfferedPlate } from './bishopPlates.ts'
import type { Look } from './colours.ts'
import { drawAlways } from './drawAlways.ts'
import { PLACES, PLATE_FRONT } from './framings.ts'
import { accuracyPlate, costsPlate, positionsPlate } from './kingPlates.ts'
import { factsPlate, readablePlate, whichPlate } from './knightPlates.ts'
import { LEAST_PRESENCE } from './motion.ts'
import { plateWork, type Movement } from './movement.ts'
import { boardPlate, fenPlate, messagePlate } from './pawnPlates.ts'
import { PLATE_CANVAS } from './plateDrawing.ts'
import { drawPlate, lengthOf, type PlateScript } from './plateScript.ts'
import { StationProgress } from './stationProgress.ts'
import { legalPlate, movesPlate, recordedPlate, refusedPlate } from './rookPlates.ts'
import { stationHeight, wholeOf } from './stations.ts'
import { CanvasSheet } from './textures.ts'
import type { Resting } from './views.ts'

/** A plate's size in scene units: 3.8 wide, in the shape of its canvas (3.8 × 1.748). */
const WIDTH = 3.8
const HEIGHT = (WIDTH * PLATE_CANVAS.height) / PLATE_CANVAS.width
/** Over the piece, as the Queen's stations; under the point. */
const RENDER_ORDER = 18
type Quality = SceneOptions['quality']

/** The canvas as a share of the full one, and whether parts fade in (design 12.1, 14.1). */
const QUALITIES = {
  full: { scale: 1, fades: true },
  light: { scale: 0.75, fades: false },
} as const satisfies Record<Quality, { scale: number; fades: boolean }>

/** How visible a plate is, and how far its own clock has got. */
interface PlateState {
  presence: number
  seconds: number
}

class Plate {
  readonly mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(WIDTH, HEIGHT),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  )
  readonly progress = new StationProgress()
  readonly length: number
  private readonly script: PlateScript
  private sheet: CanvasSheet
  /** The second of its clock that is on the canvas now, or `null` when it must be drawn anew. */
  private drawnAt: number | null = null

  constructor(script: PlateScript, quality: Quality) {
    this.script = script
    this.sheet = this.newSheet(quality)
    this.length = lengthOf(script)
    this.mesh.renderOrder = RENDER_ORDER
    this.mesh.visible = false
    drawAlways(this.mesh)
  }

  stateAt(clock: number): PlateState {
    return {
      presence: this.progress.presenceAt(clock),
      seconds: this.progress.workAt(clock) * this.length,
    }
  }

  draw({ presence, seconds }: PlateState, look: Look, quality: Quality): void {
    this.mesh.visible = presence > LEAST_PRESENCE
    if (!this.mesh.visible) return
    this.mesh.material.opacity = presence
    this.drawAt(seconds, look, quality)
  }

  /** Has `seconds` of its clock on the canvas. */
  private drawAt(seconds: number, look: Look, quality: Quality): void {
    if (this.drawnAt === seconds) return
    this.drawnAt = seconds
    const { scale, fades } = QUALITIES[quality]
    this.sheet.draw((context) => {
      context.setTransform(scale, 0, 0, scale, 0, 0)
      drawPlate({ context, look }, this.script, { seconds, fades })
    })
  }

  /** Shows it complete, wherever the camera looks, until the next {@link draw}. */
  prepare(look: Look, quality: Quality): void {
    this.drawAt(this.length, look, quality)
    this.mesh.visible = true
  }

  /** Takes a new canvas: the plate is drawn on it the next time it shows. */
  clear(quality: Quality): void {
    this.sheet.dispose()
    this.sheet = this.newSheet(quality)
    this.drawnAt = null
  }

  dispose(): void {
    this.sheet.dispose()
  }

  private newSheet(quality: Quality): CanvasSheet {
    const { scale } = QUALITIES[quality]
    const { width, height } = PLATE_CANVAS
    const sheet = new CanvasSheet({ width: width * scale, height: height * scale })
    this.mesh.material.map = sheet.texture
    return sheet
  }
}

export class Plates {
  private readonly plates: Readonly<Record<PlateId, Plate>>
  private quality: Quality
  private look: Look

  constructor(
    scene: THREE.Scene,
    { facts, tokens, words, quality }: Pick<SceneOptions, 'facts' | 'tokens' | 'words' | 'quality'>,
    look: Look,
  ) {
    const { position, setup } = facts
    const { plates } = words
    this.plates = {
      board: new Plate(boardPlate(position, plates.board), quality),
      fen: new Plate(fenPlate(position, plates.fen), quality),
      message: new Plate(messagePlate(position, plates.message), quality),
      instructions: new Plate(instructionsPlate(setup, plates.instructions), quality),
      asking: new Plate(askingPlate(setup, plates.asking), quality),
      toolsOffered: new Plate(toolsOfferedPlate(setup, plates.toolsOffered), quality),
      prompt: new Plate(promptPlate(tokens.counts, plates.prompt), quality),
      readable: new Plate(readablePlate(facts, plates.readable), quality),
      which: new Plate(whichPlate(facts, plates.which), quality),
      facts: new Plate(factsPlate(facts, plates.facts), quality),
      legal: new Plate(legalPlate(facts, plates.legal), quality),
      refused: new Plate(refusedPlate(facts, plates.refused), quality),
      moves: new Plate(movesPlate(facts, plates.moves), quality),
      recorded: new Plate(recordedPlate(facts, plates.recorded), quality),
      positions: new Plate(positionsPlate(facts, plates.positions), quality),
      costs: new Plate(costsPlate(facts, plates.costs), quality),
      accuracy: new Plate(accuracyPlate(facts, plates.accuracy), quality),
    }
    this.quality = quality
    this.look = look
    for (const [, { mesh }] of this.all) scene.add(mesh)
  }

  /** What a click can hit: each plate opens its own card (design 7.2). */
  get parts(): (readonly [THREE.Object3D, PlateId])[] {
    return this.all.map(([id, { mesh }]) => [mesh, id])
  }

  /** When the last movement is over, on the scene's clock; `-Infinity` while none runs. */
  get ends(): number {
    return Math.max(...this.all.map(([, { progress }]) => progress.ends))
  }

  private get all(): (readonly [PlateId, Plate])[] {
    return PLATE_IDS.map((id) => [id, this.plates[id]])
  }

  stateAt(id: PlateId, clock: number): PlateState {
    return this.plates[id].stateAt(clock)
  }

  /** On Next the parts of the new step's plate appear in their order; otherwise it is complete. */
  show({ stations }: Resting, movement: Movement, clock: number): void {
    for (const [id, { progress, length }] of this.all)
      progress.show(stations.includes(id), movement, clock, plateWork(movement, length))
  }

  /** Shows every plate complete until the next {@link draw}, wherever the camera looks. */
  prepare(): void {
    for (const [, plate] of this.all) plate.prepare(this.look, this.quality)
  }

  /** Every movement under way is at its end at once. */
  finish(): void {
    for (const [, { progress }] of this.all) progress.finish()
  }

  /** Draws every plate again: another theme or quality, or the fonts have arrived (design 12.1). */
  redraw(look: Look, quality: Quality): void {
    this.look = look
    this.quality = quality
    for (const [, plate] of this.all) plate.clear(quality)
  }

  /** Sets every plate as it is at `clock`; each rides in the middle of its gap of its piece. */
  draw(clock: number, opennessOf: (whole: WholeId) => number): void {
    for (const [id, plate] of this.all) {
      const whole = wholeOf(id)
      const { x, z } = PLACES[whole]
      const y = stationHeight(whole, id, opennessOf(whole))
      plate.mesh.position.set(x, y, z + PLATE_FRONT)
      plate.draw(this.stateAt(id, clock), this.look, this.quality)
    }
  }

  /** Frees the canvases; the scene frees the geometries and materials with everything else. */
  dispose(): void {
    for (const [, plate] of this.all) plate.dispose()
  }
}
