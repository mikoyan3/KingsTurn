// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The point of light the reader follows (design 11.1), as in the prototype: a small bright ball with a
// halo, a short trail and its own light, in the colour of the step. `pointWay.ts` says where it is.
import * as THREE from 'three'
import type { Look } from './colours.ts'
import { LEAST_PRESENCE } from './motion.ts'
import { hitArea } from './picking.ts'
import { TRAIL } from './pointWay.ts'
import { haloTexture } from './textures.ts'
import { setNumber } from './uniforms.ts'

const BALL_RADIUS = 0.075
/** The ball is only a few pixels wide: a click this close to it counts too. */
const HIT_RADIUS = 0.14
const LIGHT = { reach: 5, decay: 1.6 }
/** It breathes a little: by how much, and how fast, in radians per second. */
const PULSE = { size: 0.08, speed: 5.2 }
/** Over the piece and the chips; the trail under the halo. */
const RENDER_ORDER = 30
/** How large a mark of the trail is, in pixels at ten units from the camera. */
const TRAIL_SIZE = 14

const TRAIL_VERTEX = /* glsl */ `
attribute float aAge;
uniform float uPixelRatio; uniform float uSize;
varying float vAge;
void main() {
  vAge = aAge;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = uSize * uPixelRatio * (1.0 - aAge * 0.85) * (10.0 / max(-view.z, 0.1));
}`

const TRAIL_FRAGMENT = /* glsl */ `
uniform vec3 uColour; uniform float uOpacity;
varying float vAge;
void main() {
  float fall = 1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(uColour, fall * (1.0 - vAge) * uOpacity);
}`

/** The point at a moment. */
interface PointState {
  /** Where it was over the last moments, the newest first: where it is now. */
  trail: readonly THREE.Vector3[]
  presence: number
  /** The colour of the step. */
  colour: THREE.Color
  /** Seconds of the scene's clock. */
  clock: number
  reducedMotion: boolean
}

export class LightPoint {
  /** What a click on the point hits. */
  readonly hit = hitArea(HIT_RADIUS)
  private readonly group = new THREE.Group()
  private readonly ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 24, 16),
    new THREE.MeshBasicMaterial({ transparent: true }),
  )
  private readonly haloMap = haloTexture()
  private readonly halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: this.haloMap, transparent: true, depthWrite: false }),
  )
  /** Not in the group: a light that comes and goes would make three.js build every shader again. */
  private readonly light = new THREE.PointLight(0xffffff, 0, LIGHT.reach, LIGHT.decay)
  private readonly trailPlaces = new THREE.BufferAttribute(new Float32Array(TRAIL.length * 3), 3)
  private readonly trailColour = new THREE.Color()
  private readonly trail: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
  private look: Look['point']

  constructor(scene: THREE.Scene, look: Look, pixelRatio: number) {
    const ages = Array.from({ length: TRAIL.length }, (_, index) => index / (TRAIL.length - 1))
    const geometry = new THREE.BufferGeometry()
    this.trailPlaces.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('position', this.trailPlaces)
    geometry.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(ages), 1))
    this.trail = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: {
          uColour: { value: this.trailColour },
          uOpacity: { value: 0 },
          uPixelRatio: { value: pixelRatio },
          uSize: { value: TRAIL_SIZE },
        },
        vertexShader: TRAIL_VERTEX,
        fragmentShader: TRAIL_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.trail.frustumCulled = false
    this.halo.renderOrder = RENDER_ORDER
    this.trail.renderOrder = RENDER_ORDER - 1
    this.group.add(this.ball, this.halo, this.hit)
    scene.add(this.group, this.trail, this.light)
    this.look = look.point
    this.setLook(look)
  }

  setLook({ point }: Look): void {
    this.look = point
    const blending = point.additive ? THREE.AdditiveBlending : THREE.NormalBlending
    for (const material of [this.halo.material, this.trail.material]) {
      material.blending = blending
      material.needsUpdate = true
    }
  }

  setPixelRatio(ratio: number): void {
    setNumber(this.trail.material.uniforms.uPixelRatio, ratio)
  }

  draw({ trail, presence, colour, clock, reducedMotion }: PointState): void {
    const { look } = this
    const visible = presence > LEAST_PRESENCE
    this.group.visible = visible
    this.trail.visible = visible
    this.light.intensity = visible ? look.light * presence : 0
    const [place] = trail
    if (!visible || place === undefined) return

    this.group.position.copy(place)
    this.light.position.copy(place)
    trail.forEach(({ x, y, z }, index) => this.trailPlaces.setXYZ(index, x, y, z))
    this.trailPlaces.needsUpdate = true

    const pulse = reducedMotion ? 1 : 1 + PULSE.size * Math.sin(clock * PULSE.speed)
    this.ball.scale.setScalar(look.ball.size * pulse)
    this.halo.scale.setScalar(look.halo.size * pulse)
    this.ball.material.color
      .copy(colour)
      .lerp(WHITE, look.ball.whiteness)
      .multiplyScalar(look.ball.glow)
    this.ball.material.opacity = presence
    this.halo.material.color.copy(colour).multiplyScalar(look.halo.glow)
    this.halo.material.opacity = look.halo.opacity * presence
    this.light.color.copy(colour)
    this.trailColour.copy(colour).multiplyScalar(look.trail.glow)
    setNumber(this.trail.material.uniforms.uOpacity, look.trail.opacity * presence)
  }

  /** Frees the halo; the scene frees the geometries and materials with everything else. */
  dispose(): void {
    this.haloMap.dispose()
    this.halo.material.dispose()
  }
}

const WHITE = new THREE.Color(0xffffff)
