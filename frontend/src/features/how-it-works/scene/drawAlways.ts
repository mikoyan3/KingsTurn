// What the graphics card draws for the first time costs it a moment, which would hold a movement up. So
// the scene draws everything once while it loads, before the camera has its place.
import type * as THREE from 'three'

/** Has three.js draw an object, and everything in it, also where the camera does not look. */
export function drawAlways(object: THREE.Object3D): void {
  object.traverse((part) => {
    part.frustumCulled = false
  })
}
