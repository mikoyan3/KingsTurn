// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The plates (design 12.1): every station except the Queen's three is one flat panel in front of its
// gap, whose parts appear in their order. `pawnPlates.ts` says what is on each; this module gives each
// its place, and draws it again when something on it changed.
import * as THREE from 'three'
import type { PlateId, SceneOptions } from '../sceneContract.ts'
import type { WholeId } from '../tour.ts'
import type { Look } from './colours.ts'
import { PLACES, PLATE_FRONT } from './framings.ts'
import { LEAST_PRESENCE } from './motion.ts'
import { plateWork, type Movement } from './movement.ts'
import { boardPlate, fenPlate, messagePlate } from './pawnPlates.ts'
import { PLATE_CANVAS } from './plateDrawing.ts'
import { drawPlate, lengthOf, type PlateScript } from './plateScript.ts'
import { StationProgress } from './stationProgress.ts'
import { stationHeight } from './stations.ts'
import { CanvasSheet } from './textures.ts'
import type { Resting } from './views.ts'

/** A plate's size in scene units: its canvas, 3.8 wide. */
const SIZE = { width: 3.8, height: 1.748 }
/** Over the piece, as the Queen's stations; under the point. */
const RENDER_ORDER = 18
type Quality = SceneOptions['quality']

/** The canvas as a share of the full one, and whether parts fade in (design 12.1, 14.1). */
const QUALITIES = {
  full: { scale: 1, fades: true },
  light: { scale: 0.75, fades: false },
} as const satisfies Record<Quality, { scale: number; fades: boolean }>

/** How open a piece is at this moment, from 0 to 1. */
type OpennessOf = (whole: WholeId) => number

/** How visible a plate is, and how far its own clock has got. */
interface PlateState {
  presence: number
  seconds: number
}

class Plate {
  readonly mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(SIZE.width, SIZE.height),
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
    // Also drawn where the camera does not look, so that the graphics card has it from the start.
    this.mesh.frustumCulled = false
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
    { facts, words, quality }: Pick<SceneOptions, 'facts' | 'words' | 'quality'>,
    look: Look,
  ) {
    const { board, fen, message } = words.plates
    this.plates = {
      board: new Plate(boardPlate(facts.position, board), quality),
      fen: new Plate(fenPlate(facts.position, fen), quality),
      message: new Plate(messagePlate(facts.position, message), quality),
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
    const { board, fen, message } = this.plates
    return [
      ['board', board],
      ['fen', fen],
      ['message', message],
    ]
  }

  stateAt(id: PlateId, clock: number): PlateState {
    return this.plates[id].stateAt(clock)
  }

  /** On Next the parts of the new step's plate appear in their order; otherwise it is complete. */
  show({ stations }: Resting, movement: Movement, clock: number): void {
    for (const [id, { progress, length }] of this.all)
      progress.show(stations.includes(id), movement, clock, plateWork(movement, length))
  }

  /**
   * Makes every plate part of the next picture, which the reader does not see: drawn for the first
   * time on the way to it, a plate held the camera's flight up for 50 ms.
   */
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

  /** Sets every plate as it is at `clock`; each rides in the middle of its gap. */
  draw(clock: number, opennessOf: OpennessOf): void {
    for (const [id, plate] of this.all) {
      const { x, z } = PLACES.position
      const y = stationHeight('position', id, opennessOf('position'))
      plate.mesh.position.set(x, y, z + PLATE_FRONT)
      plate.draw(this.stateAt(id, clock), this.look, this.quality)
    }
  }

  /** Frees the canvases; the scene frees the geometries and materials with everything else. */
  dispose(): void {
    for (const [, plate] of this.all) plate.dispose()
  }
}
