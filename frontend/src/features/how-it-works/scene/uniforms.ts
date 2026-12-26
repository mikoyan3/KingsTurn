// How the scene changes the values its shaders read. three.js types a uniform's value as `any`, so
// each setter checks what it finds before it changes it in place.
import * as THREE from 'three'

type Uniform = THREE.IUniform<unknown> | undefined

export function setNumber(uniform: Uniform, value: number): void {
  if (uniform !== undefined) uniform.value = value
}

export function setColour(uniform: Uniform, hex: string): void {
  if (uniform?.value instanceof THREE.Color) uniform.value.set(hex)
}

export function setVector(uniform: Uniform, x: number, y: number): void {
  if (uniform?.value instanceof THREE.Vector2) uniform.value.set(x, y)
}

export function setTexture(uniform: Uniform, texture: THREE.Texture): void {
  if (uniform !== undefined) uniform.value = texture
}
