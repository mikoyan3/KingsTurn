// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { CreateScene } from './sceneContract.ts'

/**
 * Loads the scene's chunk (design 3.4): three.js and everything that uses it, downloaded only by
 * this page and only once its words are on screen. Tests replace this module to give the page a
 * fake factory (design 19.1).
 */
export async function loadScene(): Promise<CreateScene> {
  const scene = await import('./scene/index.ts')
  return scene.createScene
}
