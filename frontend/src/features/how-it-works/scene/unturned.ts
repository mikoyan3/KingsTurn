// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The parts of the pieces that are not turned on the lathe (design 8.2): the Queen's crown and the Knight's
// head. They ride on the top slice, in the piece's own material.
import * as THREE from 'three'
import type { Crown, Head, PieceShape } from './profiles.ts'

/** Straight steps of each curve of an outline in full quality. */
const OUTLINE_STEPS = 24

/** Segments of a ball, around and from top to bottom. */
const BALL_SEGMENTS = { around: 20, down: 14 }

/** What stands on the top slice of a piece, if anything. */
export function unturnedParts({ crown, head }: PieceShape, material: THREE.Material): THREE.Mesh[] {
  const parts = [
    ...(crown === undefined ? [] : crownBalls(crown, material)),
    ...(head === undefined ? [] : [headMesh(head, material)]),
  ]
  for (const part of parts) part.castShadow = true
  return parts
}

/** Balls on the rim. */
function crownBalls(
  { count, ball, radius, y, firstAngle }: Crown,
  material: THREE.Material,
): THREE.Mesh[] {
  const geometry = new THREE.SphereGeometry(ball, BALL_SEGMENTS.around, BALL_SEGMENTS.down)
  return Array.from({ length: count }, (_, k) => {
    const angle = ((firstAngle + (360 * k) / count) * Math.PI) / 180
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
    return mesh
  })
}

/** An outline in the piece's x-y plane, given depth to both sides. */
function headMesh(
  { base, depth, bevel, start, outline }: Head,
  material: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape()
  shape.moveTo(...start)
  for (const step of outline) {
    if (step[0] === 'line') shape.lineTo(...step[1])
    else shape.bezierCurveTo(...step[1], ...step[2], ...step[3])
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: OUTLINE_STEPS,
    bevelThickness: bevel.thickness,
    bevelSize: bevel.size,
    // It begins inside the outline, so the finished head is no wider than it.
    bevelOffset: -bevel.size,
    bevelSegments: bevel.segments,
  })
  geometry.translate(0, base, -depth / 2)
  return new THREE.Mesh(geometry, material)
}
