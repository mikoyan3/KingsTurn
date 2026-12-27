// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// Which part of the picture lies under a place in the window (design 7.2): the nearest one, named by
// the card it opens.
import * as THREE from 'three'
import type { Size } from '../fit.ts'
import type { CardId } from '../tour.ts'

/** A place in the window, in CSS pixels. */
export interface WindowPlace {
  x: number
  y: number
}

/** The parts a click can hit: each with everything inside it, but a part inside another is its own. */
export type Parts = ReadonlyMap<THREE.Object3D, CardId>

/** A shape that is not drawn but can be hit, for a part too small to aim at. */
export function hitMesh(shape: THREE.BufferGeometry): THREE.Mesh {
  // An invisible material is not drawn and still hit; an invisible object counts as not there.
  return new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ visible: false }))
}

/** A ball to be hit, around a small part. */
export function hitArea(radius: number): THREE.Mesh {
  return hitMesh(new THREE.SphereGeometry(radius, 12, 8))
}

const raycaster = new THREE.Raycaster()

/** The card of the part at `place` as `camera` last saw it, or `null` where there is none. */
export function partAt(
  parts: Parts,
  place: WindowPlace,
  { camera, size }: { camera: THREE.Camera; size: Size },
): CardId | null {
  const across = (place.x / size.width) * 2 - 1
  const up = 1 - (place.y / size.height) * 2
  raycaster.setFromCamera(new THREE.Vector2(across, up), camera)
  const hits = raycaster.intersectObjects([...parts.keys()].filter(isShown))
  // The raycaster also hits what is hidden inside a part that is shown.
  const nearest = hits.find(({ object }) => isShown(object))
  return nearest === undefined ? null : cardOf(nearest.object, parts)
}

/** Whether an object and everything it is in are shown. */
function isShown(object: THREE.Object3D): boolean {
  return object.visible && (object.parent === null || isShown(object.parent))
}

/** The card of the innermost part an object is in. */
function cardOf(object: THREE.Object3D, parts: Parts): CardId | null {
  const card = parts.get(object)
  if (card !== undefined) return card
  return object.parent === null ? null : cardOf(object.parent, parts)
}
