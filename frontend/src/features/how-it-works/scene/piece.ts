// A giant chess piece (design 8.2, 8.3): a lathe of its profile, cut into slices at its cuts, with a
// thin ring of light in every cut, an entry gate on the foot and an exit on top. Matte black in both
// themes. So far it stays closed: the slices lie 0.026 apart, so the seams show between them; the
// opening comes with the Queen's next ticket.
import * as THREE from 'three'
import type { Look } from './colours.ts'
import {
  clip,
  profilePoints,
  radiusAt,
  type Crown,
  type PieceShape,
  type ProfilePoint,
} from './profiles.ts'

/** How far apart the slices of a closed piece lie: the width of a seam (design 8.3). */
const SEAM = 0.026
/** Lathe segments in full quality (design 14.1). */
const SEGMENTS = 180

/** A direction on the floor, from the piece's axis. */
export interface Direction {
  x: number
  z: number
}

export interface PieceOptions {
  shape: PieceShape
  /** Where the channels arrive: one entry gate on the foot for each. */
  entries: readonly Direction[]
}

/** A material whose opacity follows the piece's, with its own full opacity. */
interface Fading {
  material: THREE.Material
  full: number
  /** Always blended (the seams): it stays transparent when the piece is solid. */
  blended: boolean
}

export class Piece {
  readonly group = new THREE.Group()
  private readonly sides: THREE.MeshPhysicalMaterial[] = []
  private readonly cutFaces: THREE.MeshStandardMaterial[] = []
  private readonly seams: THREE.MeshBasicMaterial[] = []
  private readonly entryGlows: THREE.MeshBasicMaterial[] = []
  private readonly plugs: THREE.MeshStandardMaterial[] = []
  private readonly exitGlows: THREE.MeshBasicMaterial[] = []
  private readonly fading: Fading[] = []
  private readonly textures: THREE.Texture[] = []
  private opacity = 1

  constructor({ shape, entries }: PieceOptions) {
    const points = profilePoints(shape.profile)
    const top = points.at(-1)?.[1] ?? 0
    const bounds = [0, ...shape.cuts, top]
    const grain = grainTexture()
    const rings = ringsTexture()
    this.textures.push(grain, rings)

    const slices: THREE.Group[] = []
    for (let i = 0; i < bounds.length - 1; i++) {
      const low = bounds[i] ?? 0
      const high = bounds[i + 1] ?? top
      const slice = new THREE.Group()
      slice.position.y = i * SEAM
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

      // The faces of the cuts, seen in the seams: dark, with fine rings that catch a little light.
      const face = new THREE.MeshStandardMaterial({
        metalness: 0.35,
        emissiveMap: rings,
        emissiveIntensity: 0.2,
      })
      this.cutFaces.push(face)
      this.fade(face)
      if (i > 0) slice.add(cutFace(radiusAt(points, low), low, false, face))
      if (i < bounds.length - 2) slice.add(cutFace(radiusAt(points, high), high, true, face))
      // The Queen's crown is not turned: it rides on the top slice (design 8.2).
      if (i === bounds.length - 2 && shape.crown !== undefined)
        slice.add(paint(crown(shape.crown), side))
      this.group.add(slice)
      slices.push(slice)
    }

    // A thin ring of light in every cut (tube 0.0105, at the cut's own radius).
    shape.cuts.forEach((y, i) => {
      const radius = radiusAt(points, y)
      const glow = new THREE.MeshBasicMaterial({ transparent: true })
      this.seams.push(glow)
      this.fade(glow)
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(Math.max(0.05, radius - 0.006), 0.0105, 8, SEGMENTS),
        glow,
      )
      ring.rotation.x = Math.PI / 2
      // In the middle of the seam between slice i and i + 1.
      ring.position.y = y + (i + 0.5) * SEAM
      this.group.add(ring)
    })

    // An entry gate on the side of the foot, 0.155 above the floor, for each arriving channel.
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
      gate.add(ring, stopper)
      const length = Math.hypot(direction.x, direction.z)
      const reach = shape.foot + 0.005
      gate.position.set((direction.x / length) * reach, 0.155, (direction.z / length) * reach)
      // The ring faces along the channel, outward.
      gate.rotation.y = Math.atan2(direction.x, direction.z)
      this.group.add(gate)
    }

    // The exit, where the outgoing channel starts: a smaller ring on top.
    const last = slices.at(-1)
    if (shape.exit !== null && last !== undefined) {
      const glow = new THREE.MeshBasicMaterial()
      this.exitGlows.push(glow)
      this.fade(glow)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 12, 40), glow)
      ring.rotation.x = Math.PI / 2
      ring.position.y = shape.exit + 0.005
      last.add(ring)
    }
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
    for (const seam of this.seams)
      seam.color.set(look.seam.colour).multiplyScalar(look.seam.intensity)
    // The entry glows in the colour of text on its way to the model, the exit in the colour of text
    // the model wrote.
    for (const gate of this.entryGlows) gate.color.set(look.data.blue).multiplyScalar(look.gateGlow)
    for (const plug of this.plugs) plug.color.set(look.gatePlug)
    for (const gate of this.exitGlows)
      gate.color.set(look.data.orange).multiplyScalar(look.gateGlow)
  }

  /** Fades the whole piece in or out: a plain opacity, never a dithered fade (design 9, 22). */
  setOpacity(opacity: number): void {
    if (opacity === this.opacity) return
    const wasSolid = this.opacity >= 1
    this.opacity = opacity
    this.group.visible = opacity > 0.001
    const solid = opacity >= 1
    for (const { material, full, blended } of this.fading) {
      material.opacity = full * opacity
      if (solid !== wasSolid && !blended) {
        material.transparent = !solid
        material.needsUpdate = true
      }
    }
  }

  dispose(): void {
    for (const texture of this.textures) texture.dispose()
  }

  private fade(material: THREE.Material): void {
    this.fading.push({ material, full: material.opacity, blended: material.transparent })
  }
}

function vectors(points: readonly ProfilePoint[]): THREE.Vector2[] {
  return points.map(([r, y]) => new THREE.Vector2(r, y))
}

function cutFace(
  radius: number,
  y: number,
  facingUp: boolean,
  material: THREE.Material,
): THREE.Mesh {
  const face = new THREE.Mesh(new THREE.CircleGeometry(radius, SEGMENTS), material)
  face.rotation.x = facingUp ? -Math.PI / 2 : Math.PI / 2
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

/** A fine grain, used as roughness and bump map (design 8.2). */
function grainTexture(): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (context !== null) {
    const image = context.createImageData(size, size)
    for (let i = 0; i < image.data.length; i += 4) {
      const value = 150 + Math.random() * 70
      image.data[i] = value
      image.data[i + 1] = value
      image.data[i + 2] = value
      image.data[i + 3] = 255
    }
    context.putImageData(image, 0, 0)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(10, 6)
  return texture
}

/** A machined cut face: fine concentric grooves, a few of them lit (design 8.3). */
function ringsTexture(): THREE.CanvasTexture {
  const size = 512
  const half = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (context !== null) {
    context.fillStyle = '#000'
    context.fillRect(0, 0, size, size)
    for (let radius = 6; radius < half; radius += 5) {
      const lit = radius > size * 0.36 ? 0.9 : radius % 35 < 5 ? 0.55 : 0.07
      context.strokeStyle = `rgba(255,255,255,${String(lit * (0.35 + 0.65 * (radius / half)))})`
      context.lineWidth = radius > size * 0.47 ? 3 : 1
      context.beginPath()
      context.arc(half, half, radius, 0, Math.PI * 2)
      context.stroke()
    }
    const fade = context.createRadialGradient(half, half, 0, half, half, half)
    fade.addColorStop(0, 'rgba(0,0,0,0.85)')
    fade.addColorStop(0.75, 'rgba(0,0,0,0)')
    context.fillStyle = fade
    context.fillRect(0, 0, size, size)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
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
