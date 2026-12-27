// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The graphics adapter, and the quality the picture starts in on it (design 14.1).
import type { Quality } from './sceneContract.ts'

/**
 * The adapter the scene asks for on a computer that has two. The name is read with the same wish, so
 * that it is the name of the adapter that will draw.
 */
export const POWER_PREFERENCE = 'high-performance' satisfies WebGLPowerPreference

/** The prototype's pattern: integrated adapters, and those that are only software. */
const WEAK_ADAPTER =
  /intel|iris|uhd|hd graphics|mesa|llvmpipe|swiftshader|software|basic render|adreno|mali|powervr|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics/i

/** The quality for an adapter of this name: a weak one starts in the lighter mode. */
export function qualityFor(name: string): Quality {
  return WEAK_ADAPTER.test(name) ? 'light' : 'full'
}

/**
 * The name of the graphics adapter as the browser gives it, or `null` when it draws no WebGL 2. Asks
 * a graphics context of its own and gives it back at once, because browsers allow only a few.
 */
export function adapterName(): string | null {
  if (typeof WebGL2RenderingContext === 'undefined') return null
  const context = document
    .createElement('canvas')
    .getContext('webgl2', { powerPreference: POWER_PREFERENCE })
  if (context === null) return null
  // Without the extension the plain name says it (Firefox).
  const extension = context.getExtension('WEBGL_debug_renderer_info')
  const name: unknown = context.getParameter(
    extension === null ? context.RENDERER : extension.UNMASKED_RENDERER_WEBGL,
  )
  context.getExtension('WEBGL_lose_context')?.loseContext()
  return String(name)
}
