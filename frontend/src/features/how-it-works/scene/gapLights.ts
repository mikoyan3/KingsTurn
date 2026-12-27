// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The lights in the gaps of the open piece (design 8.3). They are not the pieces' own: three.js builds
// every shader again when the number of lights in the scene changes, which would hold the picture up
// each time a piece comes or goes. One set serves all, because two pieces are never open and visible
// at once.
import * as THREE from 'three'
import { SHAPES, gapMiddle, type PieceShape } from './profiles.ts'

/** The strength of each light, its reach, and how far in front of the axis it stands. */
const GAP_LIGHT = { intensity: 3.2, reach: 5.5, decay: 1.6, front: 0.2 }

/** An open piece: where it stands, how far it is open and how visible, both from 0 to 1. */
interface OpenPiece {
  shape: PieceShape
  x: number
  z: number
  openness: number
  opacity: number
}

/** How strongly the gaps of a piece are lit, from 0 to 1. */
export function gapGlow({ openness, opacity }: Pick<OpenPiece, 'openness' | 'opacity'>): number {
  return openness * openness * opacity
}

export class GapLights {
  /** One for each gap of the piece that has the most. */
  private readonly lights: readonly THREE.PointLight[]

  constructor(scene: THREE.Scene) {
    const most = Math.max(...Object.values(SHAPES).map(({ cuts }) => cuts.length))
    this.lights = Array.from(
      { length: most },
      () => new THREE.PointLight(0xffffff, 0, GAP_LIGHT.reach, GAP_LIGHT.decay),
    )
    scene.add(...this.lights)
  }

  /** Lights the gaps of a piece in `colour`, dark while it is closed. */
  draw(piece: OpenPiece, colour: THREE.Color): void {
    const { shape, x, z, openness } = piece
    this.lights.forEach((light, gap) => {
      const isThere = gap < shape.cuts.length
      light.intensity = isThere ? GAP_LIGHT.intensity * gapGlow(piece) : 0
      if (!isThere) return
      light.position.set(x, gapMiddle(shape, gap, openness), z + GAP_LIGHT.front)
      light.color.copy(colour)
    })
  }
}
