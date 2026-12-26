// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// A giant chess piece (design 8.2, 8.3): a lathe of its profile, cut into slices at its cuts, with a
// thin ring of light in every cut, an entry gate on the foot and an exit on top. Matte black in both
// themes. Closed, the slices lie a seam apart and the light shows between them; open, they stand
// apart like an exploded view, and a light in every gap falls on the faces of the cuts. It stays one
// file, a little long, because all of it is the building of one object.
import * as THREE from 'three'
import type { Look } from './colours.ts'
import { between } from './motion.ts'
import { hitArea } from './picking.ts'
import {
  clip,
  GATE_GAP,
  gapMiddle,
  gatePlace,
  profilePoints,
  radiusAt,
  sliceLift,
  type Crown,
  type Direction,
  type PieceShape,
  type ProfilePoint,
} from './profiles.ts'
import { grainTexture, ringsTexture } from './textures.ts'

/** The gates are only a few pixels wide: a click this close to one counts too. */
const GATE_HIT_RADIUS = { entry: 0.16, exit: 0.12 }
/** How far each slice turns past the one below it while the piece opens, in radians (design 8.3). */
const SLICE_TURN = 0.16
/** The seams' light fades out in the first third of the opening (design 8.3). */
const SEAM_FADE = 1 / 3
/** How brightly the rings of the cut faces shine by themselves, closed and open. */
const CUT_GLOW = { closed: 0.2, open: 0.7 }
/** The light in each gap of an open piece: its strength, its reach, and where it stands. */
const GAP_LIGHT = { intensity: 3.2, reach: 5.5, decay: 1.6, front: 0.2 }
/** Lathe segments in full quality (design 14.1). */
const SEGMENTS = 180

export interface PieceOptions {
  shape: PieceShape
  /** Where the channels arrive: one entry gate on the foot for each. */
  entries: readonly Direction[]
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
  private readonly shape: PieceShape
  private readonly slices: readonly THREE.Group[]
  private readonly seams: readonly Seam[]
  private readonly gapLights: readonly THREE.PointLight[]
  private readonly entryGlows: THREE.MeshBasicMaterial[] = []
  private readonly plugs: THREE.MeshStandardMaterial[] = []
  private readonly exitGlows: THREE.MeshBasicMaterial[] = []
  private readonly fading: Fading[] = []
  private readonly textures: THREE.Texture[] = []
  private opacity = 1

  constructor({ shape, entries }: PieceOptions) {
    const points = profilePoints(shape.profile)
    const grain = grainTexture()
    const rings = ringsTexture()
    this.textures.push(grain, rings)
    this.shape = shape
    this.slices = this.addSlices(shape, points, grain, rings)
    this.seams = this.addSeams(shape.cuts, points)
    this.gapLights = this.addGapLights(shape.cuts)
    this.addEntryGates(shape.foot, entries)
    this.addExit(shape.exit, this.slices.at(-1))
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
    const top = points.at(-1)?.[1] ?? 0
    const bounds = [0, ...shape.cuts, top]
    const slices: THREE.Group[] = []
    for (let i = 0; i < bounds.length - 1; i++) {
      const low = bounds[i] ?? 0
      const high = bounds[i + 1] ?? top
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
      const lathe = new THREE.Mesh(
        new THREE.LatheGeometry(vectors(clip(points, low, high)), SEGMENTS),
        side,
      )
      lathe.castShadow = true
      lathe.receiveShadow = true
      slice.add(lathe)

      // The faces of the cuts: dark, with fine rings that catch a little light.
      const face = new THREE.MeshStandardMaterial({ metalness: 0.35, emissiveMap: rings })
      this.cutFaces.push(face)
      this.fade(face)
      if (i > 0) slice.add(cutFace(radiusAt(points, low), low, 'down', face))
      if (i < bounds.length - 2) slice.add(cutFace(radiusAt(points, high), high, 'up', face))
      // The Queen's crown is not turned: it rides on the top slice (design 8.2).
      if (i === bounds.length - 2 && shape.crown !== undefined)
        slice.add(paint(crown(shape.crown), side))
      this.group.add(slice)
      slices.push(slice)
    }
    return slices
  }

  /** A thin ring of light in every cut (tube 0.0105, at the cut's own radius). */
  private addSeams(cuts: readonly number[], points: readonly ProfilePoint[]): Seam[] {
    return cuts.map((y) => {
      const radius = radiusAt(points, y)
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(Math.max(0.05, radius - 0.006), 0.0105, 8, SEGMENTS),
        new THREE.MeshBasicMaterial({ transparent: true }),
      )
      ring.rotation.x = Math.PI / 2
      this.group.add(ring)
      return ring
    })
  }

  /** A light in the middle of every gap, dark while the piece is closed. */
  private addGapLights(cuts: readonly number[]): THREE.PointLight[] {
    return cuts.map(() => {
      const light = new THREE.PointLight(0xffffff, 0, GAP_LIGHT.reach, GAP_LIGHT.decay)
      this.group.add(light)
      return light
    })
  }

  /** An entry gate on the side of the foot for each arriving channel. */
  private addEntryGates(foot: number, entries: readonly Direction[]): void {
    for (const direction of entries) {
      const glow = new THREE.MeshBasicMaterial()
      this.entryGlows.push(glow)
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

  setLook(look: Look): void {
    for (const side of this.sides) {
      side.color.set(look.piece.colour)
      side.roughness = look.piece.roughness
      side.sheen = look.piece.sheen
      side.sheenRoughness = look.piece.sheenRoughness
      side.sheenColor.set(look.piece.sheenColour)
    }
    for (const face of this.cutFaces) {
      face.color.set(look.cut.colour)
      face.roughness = look.cut.roughness
      face.emissive.set(look.seam.colour)
    }
    for (const { material } of this.seams)
      material.color.set(look.seam.colour).multiplyScalar(look.seam.intensity)
    // The entry glows in the colour of text on its way to the model, the exit in its channel's.
    for (const gate of this.entryGlows)
      gate.color.set(look.carried.blue).multiplyScalar(look.gateGlow)
    for (const plug of this.plugs) plug.color.set(look.gatePlug)
    const { exit } = this.shape
    if (exit !== null) {
      for (const gate of this.exitGlows)
        gate.color.set(look.carried[exit.colour]).multiplyScalar(look.gateGlow)
    }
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
   * Slides the slices apart, from 0 (closed) to 1 (open), and lights the gaps in `gapColour`. The
   * seams and the gap lights are also as strong as the piece is visible, so this comes after
   * {@link setOpacity}.
   */
  setOpenness(openness: number, gapColour: THREE.Color): void {
    this.slices.forEach((slice, i) => {
      slice.position.y = sliceLift(this.shape, i, openness)
      slice.rotation.y = i * SLICE_TURN * openness
    })
    for (const face of this.cutFaces)
      face.emissiveIntensity = between(CUT_GLOW.closed, CUT_GLOW.open, openness)
    this.seams.forEach((seam, i) => {
      seam.position.y = gapMiddle(this.shape, i, openness)
      seam.material.opacity = Math.max(0, 1 - openness / SEAM_FADE) * this.opacity
      seam.visible = seam.material.opacity > 0
    })
    this.gapLights.forEach((light, i) => {
      light.position.set(0, gapMiddle(this.shape, i, openness), GAP_LIGHT.front)
      light.color.copy(gapColour)
      light.intensity = GAP_LIGHT.intensity * openness * openness * this.opacity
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

function cutFace(
  radius: number,
  y: number,
  facing: 'up' | 'down',
  material: THREE.Material,
): THREE.Mesh {
  const face = new THREE.Mesh(new THREE.CircleGeometry(radius, SEGMENTS), material)
  face.rotation.x = facing === 'up' ? -Math.PI / 2 : Math.PI / 2
  face.position.y = y
  face.receiveShadow = true
  return face
}

/** Gives a part that is not turned the piece's own material. */
function paint(object: THREE.Object3D, material: THREE.Material): THREE.Object3D {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.material = material
      child.castShadow = true
    }
  })
  return object
}

/** The Queen's crown: balls on the rim (design 8.2). */
function crown({ count, ball, radius, y, firstAngle }: Crown): THREE.Object3D {
  const group = new THREE.Group()
  const geometry = new THREE.SphereGeometry(ball, 20, 14)
  for (let k = 0; k < count; k++) {
    const angle = ((firstAngle + (360 * k) / count) * Math.PI) / 180
    const mesh = new THREE.Mesh(geometry)
    mesh.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
    group.add(mesh)
  }
  return group
}
