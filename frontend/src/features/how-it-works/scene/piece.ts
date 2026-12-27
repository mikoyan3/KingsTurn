// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// A giant chess piece (design 8.2, 8.3): a lathe of its profile, cut into slices at its cuts, with a
// thin ring of light in every cut, an entry gate on the foot and an exit on top. Matte black in both
// themes. Closed, the slices lie a seam apart and the light shows between them; open, they stand
// apart like an exploded view, and `gapLights.ts` lights the faces of the cuts. It stays
// one file, a little long, because all of it is the building of one object.
import * as THREE from 'three'
import { nth } from '@/shared/lib/nth.ts'
import type { Quality } from '../sceneContract.ts'
import { COLOURS, type Colour } from '../tour.ts'
import type { Look } from './colours.ts'
import { drawAlways } from './drawAlways.ts'
import { between } from './motion.ts'
import { hitArea } from './picking.ts'
import { clip, profilePoints, radiusAt, sliceBounds, type ProfilePoint } from './lathe.ts'
import {
  GATE_GAP,
  gapMiddle,
  gatePlace,
  sliceLift,
  type Direction,
  type PieceShape,
} from './profiles.ts'
import { QUALITIES } from './qualities.ts'
import { grainTexture, ringsTexture } from './textures.ts'
import type { Flare } from './seamFlares.ts'
import { unturnedParts } from './unturned.ts'

/** The gates are only a few pixels wide: a click this close to one counts too. */
const GATE_HIT_RADIUS = { entry: 0.16, exit: 0.12 }
/** How far each slice turns past the one below it while the piece opens, in radians (design 8.3). */
const SLICE_TURN = 0.16
/** The seams' light fades out in the first third of the opening (design 8.3). */
const SEAM_FADE = 1 / 3
/** How much wider the ring in a cut is at the height of a flare, so that it stands out of the piece. */
const FLARE_WIDTH = 1.025
/** From this strength on a flare has its own colour, without that of the seam at rest in it. */
const FLARE_PURE = 0.25
/** How brightly the rings of the cut faces shine by themselves, closed and open. */
const CUT_GLOW = { closed: 0.2, open: 0.7 }

/** How strong the seams of the sleeping King are, as a share of the others' (design 9). */
const ASLEEP = 0.15
/** And those of a piece that is still dark in the opening sequence: at the King's share they looked lit (design 15). */
const UNLIT = 0.03

interface Entry {
  direction: Direction
  colour: Colour
}

/** What lights a seam up, beside its own light at rest. */
interface SeamLight {
  /** The point passes it. */
  flare: Flare | null
  /** In the King, from asleep (0) to awake (1); `null` in a piece that never sleeps. */
  awake: number | null
  /** How far it is lit, from 0 to 1: less than 1 only in the opening sequence. */
  lit: number
}

export interface PieceOptions {
  shape: PieceShape
  /** Where the channels arrive, and their colours: one entry gate on the foot for each. */
  entries: readonly Entry[]
  quality: Quality
}

/** A round part of the piece, and its shape with so many straight sides. */
interface RoundPart {
  mesh: THREE.Mesh
  shapeWith: (segments: number) => THREE.BufferGeometry
}

/** The ring of an entry gate: its material, and its colour in each theme's own shade. */
interface EntryGlow {
  material: THREE.MeshBasicMaterial
  channel: Entry['colour']
  shade: THREE.Color
}

/** A material whose opacity follows the piece's, with its own full opacity. */
interface Fading {
  material: THREE.Material
  full: number
}

/** The ring of light in a cut. */
type Seam = THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>

export class Piece {
  readonly group = new THREE.Group()
  /** The entry gates and the exit, each a part of its own to a click (design 7.2). */
  readonly gates: THREE.Group[] = []
  private readonly sides: THREE.MeshPhysicalMaterial[] = []
  private readonly cutFaces: THREE.MeshStandardMaterial[] = []
  /** What has more or fewer sides in the two qualities. */
  private readonly roundParts: RoundPart[] = []
  private readonly shape: PieceShape
  private quality: Quality
  private readonly slices: readonly THREE.Group[]
  private readonly seams: readonly Seam[]
  private readonly seamShade = new THREE.Color()
  /** The colours a seam flares in as the point passes it. */
  private readonly flareShades: Readonly<Record<Colour, THREE.Color>> = {
    blue: new THREE.Color(),
    orange: new THREE.Color(),
    green: new THREE.Color(),
  }
  private flareHeight = 1
  /** The seams of the King once he is awake. */
  private readonly awakeShade = new THREE.Color()
  /** How visible the seams are at rest: less as the piece opens, and with the piece. */
  private seamOpacity = 1
  private readonly entryGlows: EntryGlow[] = []
  /** How much brighter than its colour a gate is, an entry gate only while the piece is closed. */
  private gateGlow = 1
  private readonly plugs: THREE.MeshStandardMaterial[] = []
  private readonly exitGlows: THREE.MeshBasicMaterial[] = []
  private readonly exitShade = new THREE.Color()
  private readonly fading: Fading[] = []
  private readonly textures: THREE.Texture[] = []
  private opacity = 1

  constructor({ shape, entries, quality }: PieceOptions) {
    const points = profilePoints(shape.profile)
    const grain = grainTexture()
    const rings = ringsTexture()
    this.textures.push(grain, rings)
    this.shape = shape
    this.quality = quality
    this.slices = this.addSlices(shape, points, grain, rings)
    this.seams = this.addSeams(shape.cuts, points)
    this.addEntryGates(shape.foot, entries)
    this.addExit(shape.exit, this.slices.at(-1))
    drawAlways(this.group)
  }

  /**
   * The lathed slices of the profile, with the faces of their cuts. A little long: it is one slice
   * after the other, with everything that is on it.
   */
  private addSlices(
    shape: PieceShape,
    points: readonly ProfilePoint[],
    grain: THREE.Texture,
    rings: THREE.Texture,
  ): THREE.Group[] {
    const bounds = sliceBounds(points, shape.cuts)
    const slices: THREE.Group[] = []
    for (let i = 0; i < bounds.length - 1; i++) {
      const low = nth(bounds, i)
      const high = nth(bounds, i + 1)
      const slice = new THREE.Group()
      const side = new THREE.MeshPhysicalMaterial({
        metalness: 0,
        roughnessMap: grain,
        bumpMap: grain,
        bumpScale: 0.35,
        specularIntensity: 0.4,
      })
      this.sides.push(side)
      this.fade(side)
      const outline = vectors(clip(points, low, high))
      const lathe = this.roundPart(side, (segments) => new THREE.LatheGeometry(outline, segments))
      lathe.castShadow = true
      lathe.receiveShadow = true
      slice.add(lathe)

      // The faces of the cuts: dark, with fine rings that catch a little light.
      const face = new THREE.MeshStandardMaterial({ metalness: 0.35, emissiveMap: rings })
      this.cutFaces.push(face)
      this.fade(face)
      if (i > 0) slice.add(this.cutFace(radiusAt(points, low), low, 'down', face))
      if (i < bounds.length - 2) slice.add(this.cutFace(radiusAt(points, high), high, 'up', face))
      // One by one: three.js logs an error when it is given nothing to add.
      if (i === bounds.length - 2) for (const part of unturnedParts(shape, side)) slice.add(part)
      this.group.add(slice)
      slices.push(slice)
    }
    return slices
  }

  /** A thin ring of light in every cut (tube 0.0105, at the cut's own radius). */
  private addSeams(cuts: readonly number[], points: readonly ProfilePoint[]): Seam[] {
    return cuts.map((y) => {
      const radius = radiusAt(points, y)
      const ring = this.roundPart(
        new THREE.MeshBasicMaterial({ transparent: true }),
        (segments) => new THREE.TorusGeometry(Math.max(0.05, radius - 0.006), 0.0105, 8, segments),
      )
      ring.rotation.x = Math.PI / 2
      this.group.add(ring)
      return ring
    })
  }

  /** An entry gate on the side of the foot for each arriving channel. */
  private addEntryGates(foot: number, entries: readonly Entry[]): void {
    for (const { direction, colour } of entries) {
      const glow = new THREE.MeshBasicMaterial()
      this.entryGlows.push({ material: glow, channel: colour, shade: new THREE.Color() })
      this.fade(glow)
      const plug = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.6 })
      this.plugs.push(plug)
      this.fade(plug)
      const gate = new THREE.Group()
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 12, 40), glow)
      const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 32), plug)
      stopper.rotation.x = Math.PI / 2
      gate.add(ring, stopper, hitArea(GATE_HIT_RADIUS.entry))
      this.gates.push(gate)
      const { x, y, z } = gatePlace(foot, direction)
      gate.position.set(x, y, z)
      // The ring faces along the channel, outward.
      gate.rotation.y = Math.atan2(direction.x, direction.z)
      this.group.add(gate)
    }
  }

  /** The exit, where the outgoing channel starts: a smaller ring on top of the last slice. */
  private addExit(exit: PieceShape['exit'], last: THREE.Group | undefined): void {
    if (exit === null || last === undefined) return
    const glow = new THREE.MeshBasicMaterial()
    this.exitGlows.push(glow)
    this.fade(glow)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 12, 40), glow)
    ring.rotation.x = Math.PI / 2
    const gate = new THREE.Group()
    gate.add(ring, hitArea(GATE_HIT_RADIUS.exit))
    gate.position.y = exit.y + GATE_GAP
    this.gates.push(gate)
    last.add(gate)
  }

  /** One face of a cut. */
  private cutFace(
    radius: number,
    y: number,
    facing: 'up' | 'down',
    material: THREE.Material,
  ): THREE.Mesh {
    const face = this.roundPart(material, (segments) => new THREE.CircleGeometry(radius, segments))
    face.rotation.x = facing === 'up' ? -Math.PI / 2 : Math.PI / 2
    face.position.y = y
    face.receiveShadow = true
    return face
  }

  /** A round part, with the sides of the piece's quality. */
  private roundPart<Shape extends THREE.BufferGeometry, Material extends THREE.Material>(
    material: Material,
    shapeWith: (segments: number) => Shape,
  ): THREE.Mesh<Shape, Material> {
    const mesh = new THREE.Mesh(shapeWith(QUALITIES[this.quality].latheSegments), material)
    this.roundParts.push({ mesh, shapeWith })
    return mesh
  }

  /** Turns the round parts anew. The sheen follows with {@link setLook}, which comes after it. */
  setQuality(quality: Quality): void {
    if (quality === this.quality) return
    this.quality = quality
    for (const { mesh, shapeWith } of this.roundParts) {
      mesh.geometry.dispose()
      mesh.geometry = shapeWith(QUALITIES[quality].latheSegments)
    }
  }

  setLook(look: Look): void {
    const { hasSheen } = QUALITIES[this.quality]
    for (const side of this.sides) {
      side.color.set(look.piece.colour)
      side.roughness = look.piece.roughness
      side.sheen = hasSheen ? look.piece.sheen : 0
      side.sheenRoughness = look.piece.sheenRoughness
      side.sheenColor.set(look.piece.sheenColour)
    }
    for (const face of this.cutFaces) {
      face.color.set(look.cut.colour)
      face.roughness = look.cut.roughness
      face.emissive.set(look.seam.colour)
    }
    this.seamShade.set(look.seam.colour).multiplyScalar(look.seam.intensity)
    this.flareHeight = look.seam.flare.height
    for (const colour of COLOURS)
      this.flareShades[colour].set(look.carried[colour]).multiplyScalar(look.seam.flare.glow)
    this.awakeShade.set(look.carried.green).multiplyScalar(look.seam.awakeGlow)
    // Each gate has the colour of its channel.
    for (const { channel, shade } of this.entryGlows) shade.set(look.carried[channel])
    this.gateGlow = look.gateGlow
    for (const plug of this.plugs) plug.color.set(look.gatePlug)
    const { exit } = this.shape
    if (exit !== null) this.exitShade.set(look.carried[exit.colour])
  }

  /** Fades the whole piece in or out: a plain opacity, never a dithered fade (design 9, 22). */
  setOpacity(opacity: number): void {
    if (opacity === this.opacity) return
    const wasSolid = this.opacity >= 1
    this.opacity = opacity
    this.group.visible = opacity > 0.001
    const solid = opacity >= 1
    for (const { material, full } of this.fading) {
      material.opacity = full * opacity
      if (solid !== wasSolid) {
        material.transparent = !solid
        material.needsUpdate = true
      }
    }
  }

  /**
   * Slides the slices apart, from 0 (closed) to 1 (open). The seams are also as strong as the piece is
   * visible, so this comes after {@link setOpacity}.
   */
  setOpenness(openness: number): void {
    this.slices.forEach((slice, i) => {
      slice.position.y = sliceLift(this.shape, i, openness)
      slice.rotation.y = i * SLICE_TURN * openness
    })
    for (const face of this.cutFaces)
      face.emissiveIntensity = between(CUT_GLOW.closed, CUT_GLOW.open, openness)
    this.seamOpacity = Math.max(0, 1 - openness / SEAM_FADE) * this.opacity
    this.seams.forEach((seam, i) => {
      seam.position.y = gapMiddle(this.shape, i, openness)
      seam.visible = this.seamOpacity > 0
    })
  }

  /**
   * Lights the gates, as far as the piece is lit (0 to 1). An entry gate stops glowing while the piece opens:
   * the first plate stands right above it, and nothing glows over text (design 12.1).
   */
  setGates({ openness, lit }: { openness: number; lit: number }): void {
    for (const { material, shade } of this.entryGlows)
      material.color.copy(shade).multiplyScalar(lit * between(this.gateGlow, 1, openness))
    for (const material of this.exitGlows)
      material.color.copy(this.exitShade).multiplyScalar(lit * this.gateGlow)
  }

  /**
   * Lights the seams, from the bottom up: as the point passes them, and as the King wakes. They are also
   * as strong as the opening leaves them, so this comes after {@link setOpenness}.
   */
  setSeams(lights: readonly SeamLight[]): void {
    this.seams.forEach(({ material, scale }, i) => {
      const { flare, awake, lit } = nth(lights, i)
      const strength = flare?.strength ?? 0
      material.opacity = this.seamOpacity * between(UNLIT, between(ASLEEP, 1, awake ?? 1), lit)
      material.color.copy(this.seamShade).lerp(this.awakeShade, awake ?? 0)
      if (flare !== null)
        material.color.lerp(this.flareShades[flare.colour], Math.min(1, strength / FLARE_PURE))
      // The ring lies on its side: its own z is the height of the cut.
      const width = between(1, FLARE_WIDTH, strength)
      scale.set(width, width, between(1, this.flareHeight, strength))
    })
  }

  dispose(): void {
    for (const texture of this.textures) texture.dispose()
  }

  private fade(material: THREE.Material): void {
    this.fading.push({ material, full: material.opacity })
  }
}

function vectors(points: readonly ProfilePoint[]): THREE.Vector2[] {
  return points.map(([r, y]) => new THREE.Vector2(r, y))
}
