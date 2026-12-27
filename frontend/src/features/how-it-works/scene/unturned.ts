// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The parts of the pieces that are not turned on the lathe (design 8.2): the Queen's crown, the Knight's
// head and the Rook's battlements. They ride on the top slice, in the piece's own material.
import * as THREE from 'three'
import type { Battlements, Crown, Head, PieceShape } from './profiles.ts'

/** Straight steps of each curve of an outline in full quality. */
const OUTLINE_STEPS = 24

/** Segments of a ball, around and from top to bottom. */
const BALL_SEGMENTS = { around: 20, down: 14 }

/** What stands on the top slice of a piece, if anything. */
export function unturnedParts(
  { crown, head, battlements }: PieceShape,
  material: THREE.Material,
): THREE.Mesh[] {
  const parts = [
    ...(crown === undefined ? [] : crownBalls(crown, material)),
    ...(head === undefined ? [] : [headMesh(head, material)]),
    ...(battlements === undefined ? [] : battlementMeshes(battlements, material)),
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

/** Pieces of a ring on the rim. */
function battlementMeshes(
  { count, inner, outer, width, firstAngle, y, height, bevel }: Battlements,
  material: THREE.Material,
): THREE.Mesh[] {
  // The outline lies in the x-y plane and is then laid down, which turns its angles the other way round.
  const from = THREE.MathUtils.degToRad(-firstAngle - width)
  const to = THREE.MathUtils.degToRad(-firstAngle)
  const outline = new THREE.Shape()
  outline.absarc(0, 0, outer, from, to, false)
  outline.absarc(0, 0, inner, to, from, true)
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: height,
    curveSegments: OUTLINE_STEPS,
    bevelThickness: bevel.size,
    bevelSize: bevel.size,
    // It begins inside the outline, so the finished part is no wider than it.
    bevelOffset: -bevel.size,
    bevelSegments: bevel.segments,
  })
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, y, 0)
  return Array.from({ length: count }, (_, k) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.rotation.y = (-2 * Math.PI * k) / count
    return mesh
  })
}
