// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The pieces' fades (design 5, 9 and 11.3): what a running one does when the reader moves on. The
// Queen is the only piece built so far; nothing is drawn.
import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BuiltPieces } from './builtPieces.ts'

beforeEach(() => {
  // jsdom draws no canvas: the pieces' textures stay blank.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

/** The Queen on her way in since second 0: she fades in from 1.0 to 1.6. */
function queenComing(): BuiltPieces {
  const pieces = new BuiltPieces(new THREE.Scene())
  pieces.show('model', 'travel', 0)
  return pieces
}

describe('a fade under way', () => {
  it('jumps to its end when Next goes on within the piece', () => {
    const pieces = queenComing()

    pieces.show('model', 'travel', 0.5)

    expect(pieces.opacityOf('model', 0.5)).toBe(1)
  })

  it('jumps to its end when Next goes on to another piece, and the next one starts', () => {
    const pieces = queenComing()

    pieces.show('tools', 'travel', 0.5)

    // The old piece goes 3.4 to 4.0 after the key press (design 11.3).
    expect(pieces.opacityOf('model', 0.5)).toBe(1)
    expect(pieces.opacityOf('model', 3.9)).toBe(1)
    expect(pieces.opacityOf('model', 4.5)).toBe(0)
  })

  it('jumps to its end when a step is shown at once', () => {
    const pieces = queenComing()

    pieces.show('model', 'jump', 0.5)

    expect(pieces.opacityOf('model', 0.5)).toBe(1)
  })

  it('jumps to its end when motion is reduced', () => {
    const pieces = queenComing()

    pieces.finish()

    expect(pieces.opacityOf('model', 0.5)).toBe(1)
    expect(pieces.ends).toBe(-Infinity)
  })
})
