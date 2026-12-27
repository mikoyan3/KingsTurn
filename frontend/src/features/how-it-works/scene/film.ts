// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The film look (design 13): the scene drawn with multisampling, bloom on light sources in the dark
// theme, then a little colour fringe at the edges, a vignette and grain. As in the prototype.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { CopyShader } from 'three/addons/shaders/CopyShader.js'
import type { Quality } from '../sceneContract.ts'
import type { Look } from './colours.ts'
import { QUALITIES } from './qualities.ts'
import { setColour, setNumber, setVector } from './uniforms.ts'

/**
 * Draws the scene into its own multisampled target and copies it into the composer's buffer. The
 * composer's own targets stay single-sampled: three.js throws a multisampled buffer away after
 * resolving it, and the bloom pass, which adds onto the read buffer, would add onto nothing
 * (design 22).
 */
class MultisampledScenePass extends Pass {
  private readonly target: THREE.WebGLRenderTarget
  private readonly copy: FullScreenQuad
  private readonly copyMaterial: THREE.ShaderMaterial
  private readonly scene: THREE.Scene
  private readonly camera: THREE.Camera

  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    super()
    this.scene = scene
    this.camera = camera
    this.needsSwap = false
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    this.copyMaterial = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms),
      vertexShader: CopyShader.vertexShader,
      fragmentShader: CopyShader.fragmentShader,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    })
    this.copy = new FullScreenQuad(this.copyMaterial)
  }

  /** How many samples each pixel has; the target is made anew at the next picture. */
  setSamples(samples: number): void {
    this.target.samples = samples
    this.target.dispose()
  }

  override setSize(width: number, height: number): void {
    this.target.setSize(width, height)
  }

  override render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ): void {
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(this.scene, this.camera)
    const diffuse = this.copyMaterial.uniforms.tDiffuse
    if (diffuse !== undefined) diffuse.value = this.target.texture
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer)
    this.copy.render(renderer)
  }

  override dispose(): void {
    this.target.dispose()
    this.copyMaterial.dispose()
    this.copy.dispose()
  }
}

const FILM_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse; uniform float uTime; uniform float uGrain; uniform float uVignette;
uniform vec3 uVignetteColour; uniform float uFringe; uniform vec2 uResolution;
varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 centred = vUv - 0.5;
  vec2 shift = centred * dot(centred, centred) * uFringe * 4.0;
  vec3 colour = vec3(
    texture2D(tDiffuse, vUv + shift).r,
    texture2D(tDiffuse, vUv).g,
    texture2D(tDiffuse, vUv - shift).b
  );
  float vignette = 1.0 - smoothstep(0.28, 0.92, length(centred * vec2(1.0, 1.12)));
  colour = mix(uVignetteColour, colour, mix(1.0, vignette, uVignette));
  colour += (hash(vUv * uResolution + floor(uTime * 24.0) * 7.13) - 0.5) * uGrain;
  gl_FragColor = vec4(colour, 1.0);
}`

const FILM_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

export class Film {
  private readonly composer: EffectComposer
  private readonly scenePass: MultisampledScenePass
  private readonly bloom: UnrealBloomPass
  /** The strength of the glow in this look. */
  private fullGlow = 0
  private readonly output = new OutputPass()
  private readonly film: ShaderPass
  private readonly renderer: THREE.WebGLRenderer
  private bloomScale = 1

  /** Draws nothing useful before {@link setQuality}, {@link setLook} and {@link setSize}. */
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer
    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    this.composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType }),
    )
    this.scenePass = new MultisampledScenePass(scene, camera)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0, 0, 1)
    this.film = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uGrain: { value: 0 },
        uVignette: { value: 0 },
        uVignetteColour: { value: new THREE.Color() },
        uFringe: { value: 0 },
        uResolution: { value: new THREE.Vector2(size.x, size.y) },
      },
      vertexShader: FILM_VERTEX,
      fragmentShader: FILM_FRAGMENT,
    })
    this.composer.addPass(this.scenePass)
    this.composer.addPass(this.bloom)
    this.composer.addPass(this.output)
    this.composer.addPass(this.film)
  }

  setLook(look: Look): void {
    this.bloom.enabled = look.bloom.on
    this.fullGlow = look.bloom.strength
    this.bloom.radius = look.bloom.radius
    this.bloom.threshold = look.bloom.threshold
    const film = this.film.uniforms
    setNumber(film.uGrain, look.film.grain)
    setNumber(film.uVignette, look.film.vignette)
    setNumber(film.uFringe, look.film.fringe)
    setColour(film.uVignetteColour, look.film.vignetteColour)
  }

  /** Makes the light sources glow at a share of the look's strength, from 0 to 1. */
  setGlow(share: number): void {
    this.bloom.strength = this.fullGlow * share
  }

  /** Multisampling and the bloom's size (design 14.1). {@link setSize} comes after it. */
  setQuality(quality: Quality): void {
    const { samples, bloomScale } = QUALITIES[quality]
    this.scenePass.setSamples(samples)
    this.bloomScale = bloomScale
  }

  /** Sizes every buffer to the window, in CSS pixels times the renderer's pixel ratio. */
  setSize(width: number, height: number): void {
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(width, height)
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    this.scenePass.setSize(size.x, size.y)
    this.bloom.setSize(size.x * this.bloomScale, size.y * this.bloomScale)
    // What glows is always picked out at the pass's own half of the full picture, and only blurred smaller:
    // picked out smaller, it skips rows, and a seam one pixel high glows in blotches that flicker as the
    // camera moves.
    this.bloom.renderTargetBright.setSize(Math.round(size.x / 2), Math.round(size.y / 2))
    setVector(this.film.uniforms.uResolution, size.x, size.y)
  }

  render(seconds: number): void {
    setNumber(this.film.uniforms.uTime, seconds)
    this.composer.render()
  }

  dispose(): void {
    this.scenePass.dispose()
    this.bloom.dispose()
    this.output.dispose()
    this.film.dispose()
    this.composer.dispose()
  }
}
