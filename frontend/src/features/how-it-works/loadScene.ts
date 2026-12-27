// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { CreateScene } from './sceneContract.ts'

/** Resolves once the browser has drawn what is on the page now; at once in a hidden tab, which draws nothing. */
function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (document.hidden) {
      resolve()
      return
    }
    // A frame's callback runs just before it is drawn: by the second one the first is on the screen.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        resolve()
      })
    })
  })
}

/**
 * Loads the scene's chunk (design 3.4): three.js and everything that uses it, downloaded only by
 * this page and only once its words are on screen. Making a scene then holds up the page and the graphics card,
 * for three seconds on a first visit, so the words are drawn before. Tests replace this module to give the page a
 * fake factory (design 19.1).
 */
export async function loadScene(): Promise<CreateScene> {
  const scene = await import('./scene/index.ts')
  await nextPaint()
  return scene.createScene
}
