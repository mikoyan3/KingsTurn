// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The textures of the pieces and their stations, drawn on canvases: nothing is loaded from a file.
import * as THREE from 'three'

/** The app's fonts, as a canvas names them (`--font-sans` and `--font-heading` in `index.css`). */
export const SANS = "'Hanken Grotesk Variable', system-ui, sans-serif"
export const HEADING = "'Bricolage Grotesque Variable', system-ui, sans-serif"

/** How sharp a texture stays when it is seen at an angle. */
const ANISOTROPY = 8

/** A canvas of `width` by `height` with `draw` on it, as a texture. */
function canvasTexture(
  { width, height }: { width: number; height: number },
  draw: (context: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  // `null` only when the browser cannot give one more canvas: the texture then stays blank.
  const context = canvas.getContext('2d')
  if (context !== null) draw(context)
  return new THREE.CanvasTexture(canvas)
}

/** A canvas with words or colours on it, seen as they were drawn. */
export function drawnTexture(
  size: { width: number; height: number },
  draw: (context: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  return asSeen(canvasTexture(size, draw))
}

/** A canvas that is drawn on again and again, as a texture: each drawing replaces the one before. */
export class CanvasSheet {
  readonly texture: THREE.CanvasTexture
  private readonly context: CanvasRenderingContext2D | null

  constructor({ width, height }: { width: number; height: number }) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    // `null` only when the browser cannot give one more canvas: the texture then stays blank.
    // In main memory: from the graphics card's own canvas each drawing took so long to become a texture that
    // every tenth frame was late while a plate's parts appeared (#309).
    this.context = canvas.getContext('2d', { willReadFrequently: true })
    this.texture = asSeen(new THREE.CanvasTexture(canvas))
  }

  draw(how: (context: CanvasRenderingContext2D) => void): void {
    if (this.context !== null) how(this.context)
    this.texture.needsUpdate = true
  }

  dispose(): void {
    this.texture.dispose()
  }
}

/** Shows a texture's colours as they were drawn, and sharp at an angle. */
function asSeen(texture: THREE.CanvasTexture): THREE.CanvasTexture {
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = ANISOTROPY
  return texture
}

/** A fine grain, used as roughness and bump map (design 8.2). */
export function grainTexture(): THREE.CanvasTexture {
  const size = 256
  const texture = canvasTexture({ width: size, height: size }, (context) => {
    const image = context.createImageData(size, size)
    for (let i = 0; i < image.data.length; i += 4) {
      const value = 150 + Math.random() * 70
      image.data[i] = value
      image.data[i + 1] = value
      image.data[i + 2] = value
      image.data[i + 3] = 255
    }
    context.putImageData(image, 0, 0)
  })
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(10, 6)
  return texture
}

/** The point's halo: bright in the middle, gone at the edge (design 11.1). */
export function haloTexture(): THREE.CanvasTexture {
  const size = 128
  const half = size / 2
  return drawnTexture({ width: size, height: size }, (context) => {
    const glow = context.createRadialGradient(half, half, 0, half, half, half)
    glow.addColorStop(0, 'rgba(255,255,255,1)')
    glow.addColorStop(0.18, 'rgba(255,255,255,0.55)')
    glow.addColorStop(0.45, 'rgba(255,255,255,0.12)')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    context.fillStyle = glow
    context.fillRect(0, 0, size, size)
  })
}

/** A machined cut face: fine concentric grooves, a few of them lit (design 8.3). */
export function ringsTexture(): THREE.CanvasTexture {
  const size = 512
  const half = size / 2
  const texture = canvasTexture({ width: size, height: size }, (context) => {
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
  })
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
