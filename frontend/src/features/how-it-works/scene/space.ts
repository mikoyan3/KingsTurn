// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The space the pieces float in (design 8.5, 13): sky, fog, the light rig, the ground and the dust.
// As in the prototype; no light shaft, no stars, no real shadow on the ground (all three were tried
// and rejected). A pool of light and a contact shadow lie under every visible piece. The shaders stay
// in this file with the class, because their uniforms and the code that feeds them change together.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { WHOLE_IDS } from '../tour.ts'
import type { Quality } from '../sceneContract.ts'
import type { Look } from './colours.ts'
import { between } from './motion.ts'
import { QUALITIES } from './qualities.ts'
import { setColour, setNumber, setVector } from './uniforms.ts'

// Windows runs these shaders through Direct3D: `smoothstep` with reversed edges gives 0 there, and
// `pow` of a negative number NaN, so every edge is in order and every base clamped (design 22).
const SKY_VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = normalize(position);
  vec4 projected = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = projected.xyww;
}`

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uTop; uniform vec3 uMiddle; uniform vec3 uBottom;
uniform vec3 uGlowStart; uniform vec3 uGlowEnd; uniform vec3 uStartAt; uniform vec3 uEndAt;
uniform float uGlowStartStrength; uniform float uGlowEndStrength;
varying vec3 vDirection;
void main() {
  vec3 direction = normalize(vDirection);
  float up = direction.y;
  vec3 colour = up > 0.0
    ? mix(uMiddle, uTop, smoothstep(0.0, 0.85, up))
    : mix(uMiddle, uBottom, smoothstep(0.0, 0.55, -up));
  float start = max(dot(direction, normalize(uStartAt)), 0.0);
  float end = max(dot(direction, normalize(uEndAt)), 0.0);
  colour = mix(colour, uGlowStart, clamp(pow(start, 2.6) * uGlowStartStrength, 0.0, 1.0));
  colour = mix(colour, uGlowEnd, clamp(pow(end, 2.6) * uGlowEndStrength, 0.0, 1.0));
  gl_FragColor = vec4(colour, 1.0);
}`

const GROUND_VERTEX = /* glsl */ `
varying vec2 vPlace;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPlace = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`

/** Under how many pieces the ground has light and shadow: one place for each piece there can be. */
const MOST_PIECES = WHOLE_IDS.length

// Each of `uPieces` is where a piece stands (x, z) and how visible it is.
const GROUND_FRAGMENT = /* glsl */ `
uniform vec3 uColour; uniform float uOpacity; uniform vec2 uCentre;
uniform vec3 uPool; uniform float uPoolStrength; uniform vec3 uPieces[${String(MOST_PIECES)}];
uniform float uShadow; uniform float uShadowSize;
varying vec2 vPlace;
void main() {
  float fade = 1.0 - smoothstep(6.0, 46.0, length(vPlace - uCentre));
  float pool = 0.0;
  float contact = 0.0;
  for (int i = 0; i < ${String(MOST_PIECES)}; i++) {
    vec2 away = vPlace - uPieces[i].xy;
    float there = uPieces[i].z;
    pool = max(pool, there * exp(-pow(length(away) / 7.0, 2.0)));
    contact = max(contact, there * exp(-pow(length(away - vec2(0.1, -0.15)) / uShadowSize, 2.0)));
  }
  vec3 colour = uColour + uPool * pool * uPoolStrength;
  colour = mix(colour, colour * 0.25, contact * uShadow);
  float alpha = max(fade * uOpacity, contact * uShadow * 0.9);
  gl_FragColor = vec4(colour, alpha);
}`

const DUST_VERTEX = /* glsl */ `
attribute float aSize; attribute float aSeed;
uniform float uTime; uniform float uPixelRatio;
varying float vAlpha;
void main() {
  vec3 place = position;
  place.y += mod(uTime * (0.05 + aSeed * 0.08) + aSeed * 30.0, 22.0) - 11.0;
  place.x += sin(uTime * 0.13 + aSeed * 40.0) * 0.6;
  place.z += cos(uTime * 0.11 + aSeed * 17.0) * 0.6;
  vec4 view = modelViewMatrix * vec4(place, 1.0);
  gl_Position = projectionMatrix * view;
  float distance = -view.z;
  gl_PointSize = aSize * uPixelRatio * (34.0 / max(distance, 0.1));
  vAlpha = (1.0 - smoothstep(12.0, 60.0, distance)) * smoothstep(1.5, 4.0, distance);
}`

const DUST_FRAGMENT = /* glsl */ `
uniform vec3 uColour; uniform float uOpacity;
varying float vAlpha;
void main() {
  float fall = 1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(uColour, fall * fall * vAlpha * uOpacity);
}`

/** Dust motes: small, dim and slow, or they read as stars (design 22). The lighter mode draws the first few. */
const MOST_DUST = QUALITIES.full.dust

/** The ground lies below the pieces' floors, so they float (design 8.1). */
const GROUND_Y = -0.75

/** How much the room that lights the pieces is blurred (three.js's sigma, in radians). */
const ENVIRONMENT_BLUR = 0.04

/** The fog has its full density up to this camera distance, and thins beyond it (design 10.3). */
const FULL_FOG_DISTANCE = 24

/** How far the shadows reach to both sides of the camera's target: around one piece or two, and all six. */
const SHADOW_REACH = { piece: 10, row: 17 }

/** Where the camera is, for what turns and moves with it. */
interface Followed {
  target: THREE.Vector3
  azimuth: number
  distance: number
  overview: number
}

export class Space {
  private readonly sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  private readonly ground: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>
  private readonly dust: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly fog = new THREE.FogExp2(0x000000, 0.012)
  /** The key light and the two rims turn with the camera and stand at its target (design 10.3). */
  private readonly rig = new THREE.Group()
  private readonly key = new THREE.DirectionalLight()
  private readonly rimLeft = new THREE.DirectionalLight()
  private readonly rimRight = new THREE.DirectionalLight()
  private readonly hemisphere = new THREE.HemisphereLight()
  private environment: THREE.WebGLRenderTarget
  private look: Look | null = null
  private readonly pieces = Array.from({ length: MOST_PIECES }, () => new THREE.Vector3())
  private readonly scene: THREE.Scene

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene
    this.environment = drawEnvironment(renderer)
    scene.environment = this.environment.texture
    scene.fog = this.fog

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(300, 48, 24),
      new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: new THREE.Color() },
          uMiddle: { value: new THREE.Color() },
          uBottom: { value: new THREE.Color() },
          uGlowStart: { value: new THREE.Color() },
          uGlowEnd: { value: new THREE.Color() },
          uStartAt: { value: new THREE.Vector3(-0.75, 0.45, -0.5) },
          uEndAt: { value: new THREE.Vector3(0.8, -0.25, -0.45) },
          uGlowStartStrength: { value: 0 },
          uGlowEndStrength: { value: 0 },
        },
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    )
    this.sky.renderOrder = -10
    this.sky.frustumCulled = false

    this.ground = new THREE.Mesh(
      new THREE.CircleGeometry(48, 96),
      new THREE.ShaderMaterial({
        uniforms: {
          uColour: { value: new THREE.Color() },
          uOpacity: { value: 0 },
          uCentre: { value: new THREE.Vector2() },
          uPool: { value: new THREE.Color() },
          uPoolStrength: { value: 0 },
          uPieces: { value: this.pieces },
          uShadow: { value: 0 },
          uShadowSize: { value: 2 },
        },
        vertexShader: GROUND_VERTEX,
        fragmentShader: GROUND_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.ground.rotation.x = -Math.PI / 2
    this.ground.position.y = GROUND_Y
    this.ground.renderOrder = -5

    this.dust = new THREE.Points(
      dustGeometry(),
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: renderer.getPixelRatio() },
          uColour: { value: new THREE.Color() },
          uOpacity: { value: 0 },
        },
        vertexShader: DUST_VERTEX,
        fragmentShader: DUST_FRAGMENT,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    )
    this.dust.frustumCulled = false
    this.dust.renderOrder = 6

    this.key.position.set(-5.5, 17, 7.5)
    this.key.target.position.set(0, 3, 0)
    this.rimLeft.position.set(-11, 5, -9)
    this.rimRight.position.set(11, 7, -8)
    this.rig.add(this.key, this.key.target, this.rimLeft, this.rimRight)

    this.shapeShadows()

    scene.add(this.sky, this.ground, this.dust, this.rig, this.hemisphere)
  }

  /** How much dust there is, and whether real shadows fall between the slices of a piece (design 14.1). */
  setQuality(quality: Quality): void {
    const { dust, shadowMap } = QUALITIES[quality]
    this.dust.geometry.setDrawRange(0, dust)
    this.key.castShadow = shadowMap !== null
    const { shadow } = this.key
    // Freed when it is not needed, and made anew when it is.
    shadow.dispose()
    shadow.map = null
    if (shadowMap !== null) shadow.mapSize.set(shadowMap, shadowMap)
  }

  /** Draws the room that lights the pieces again: a lost graphics context takes it along (design 14.3). */
  renewEnvironment(renderer: THREE.WebGLRenderer): void {
    this.environment.dispose()
    this.environment = drawEnvironment(renderer)
    this.scene.environment = this.environment.texture
  }

  setLook(look: Look): void {
    this.look = look
    const sky = this.sky.material.uniforms
    setColour(sky.uTop, look.sky.top)
    setColour(sky.uMiddle, look.sky.middle)
    setColour(sky.uBottom, look.sky.bottom)
    setColour(sky.uGlowStart, look.sky.glowStart)
    setColour(sky.uGlowEnd, look.sky.glowEnd)
    setNumber(sky.uGlowStartStrength, look.sky.glowStartStrength)
    setNumber(sky.uGlowEndStrength, look.sky.glowEndStrength)

    this.fog.color.set(look.fog.colour)
    this.fog.density = look.fog.density
    this.scene.environmentIntensity = look.environment
    this.key.color.set(look.key.colour)
    this.rimLeft.color.set(look.rimLeft.colour)
    this.rimRight.color.set(look.rimRight.colour)
    this.hemisphere.color.set(look.hemisphere.sky)
    this.hemisphere.groundColor.set(look.hemisphere.ground)
    this.hemisphere.intensity = look.hemisphere.intensity

    const ground = this.ground.material.uniforms
    setColour(ground.uColour, look.ground.colour)
    setNumber(ground.uOpacity, look.ground.opacity)
    setColour(ground.uPool, look.seam.colour)
    setNumber(ground.uPoolStrength, look.ground.pool)
    setNumber(ground.uShadow, look.ground.shadow)

    const dust = this.dust.material
    setColour(dust.uniforms.uColour, look.dust.colour)
    setNumber(dust.uniforms.uOpacity, look.dust.opacity)
    dust.blending = look.dust.additive ? THREE.AdditiveBlending : THREE.NormalBlending
    dust.needsUpdate = true
  }

  /**
   * Turns the light rig with the camera and stands it at the camera's target, so a black piece is
   * lit the same way from every side; thins the fog with distance, so a far view stays clear. On the way to
   * the view of all six pieces (`overview` 1) its lights grow stronger, and its shadows reach the whole row.
   */
  follow({ target, azimuth, distance, overview }: Followed): void {
    this.rig.position.copy(target)
    this.rig.rotation.y = azimuth
    // The dust drifts around the piece the camera looks at.
    this.dust.position.set(target.x, 0, target.z)
    setVector(this.ground.material.uniforms.uCentre, target.x, target.z)
    this.reachShadows(between(SHADOW_REACH.piece, SHADOW_REACH.row, overview))
    if (this.look === null) return
    const { fog, key, rimLeft, rimRight, overviewLight } = this.look
    this.fog.density = fog.density * Math.min(1, FULL_FOG_DISTANCE / distance)
    const stronger = between(1, overviewLight, overview)
    this.key.intensity = key.intensity * stronger
    this.rimLeft.intensity = rimLeft.intensity * stronger
    this.rimRight.intensity = rimRight.intensity * stronger
  }

  /** Lets the key light cast shadows so far to both sides of its target. */
  private reachShadows(reach: number): void {
    const { camera } = this.key.shadow
    if (camera.right === reach) return
    camera.left = -reach
    camera.right = reach
    camera.updateProjectionMatrix()
  }

  /**
   * The pool of light and the contact shadow under every piece (design 8.5), as strong as the piece is
   * visible.
   */
  setPieces(pieces: readonly { x: number; z: number; opacity: number }[]): void {
    this.pieces.forEach((place, index) => {
      const { x, z, opacity } = pieces[index] ?? { x: 0, z: 0, opacity: 0 }
      place.set(x, z, opacity)
    })
  }

  /**
   * The real shadows between the slices of a piece come from the key light; the ground gets only the soft
   * contact shadow.
   */
  private shapeShadows(): void {
    const camera = this.key.shadow.camera
    camera.top = 16
    camera.bottom = -8
    camera.near = 2
    camera.far = 50
    this.reachShadows(SHADOW_REACH.piece)
    this.key.shadow.radius = 5
    this.key.shadow.bias = -0.0004
    this.key.shadow.normalBias = 0.02
  }

  /** The dust's own clock; it stands still under reduced motion (design 11.4). */
  setTime(seconds: number): void {
    setNumber(this.dust.material.uniforms.uTime, seconds)
  }

  setPixelRatio(ratio: number): void {
    setNumber(this.dust.material.uniforms.uPixelRatio, ratio)
  }

  dispose(): void {
    this.environment.dispose()
    this.scene.environment = null
    this.key.dispose()
  }
}

/** A room with soft lights, blurred, as three.js's materials take it. */
function drawEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const generator = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = generator.fromScene(room, ENVIRONMENT_BLUR)
  room.dispose()
  generator.dispose()
  return environment
}

function dustGeometry(): THREE.BufferGeometry {
  const places = new Float32Array(MOST_DUST * 3)
  const sizes = new Float32Array(MOST_DUST)
  const seeds = new Float32Array(MOST_DUST)
  for (let i = 0; i < MOST_DUST; i++) {
    const radius = 2.5 + Math.pow(Math.random(), 1.6) * 13
    const angle = Math.random() * Math.PI * 2
    places[i * 3] = Math.cos(angle) * radius
    places[i * 3 + 1] = Math.random() * 22 - 4
    places[i * 3 + 2] = Math.sin(angle) * radius - 1
    sizes[i] = Math.random() < 0.04 ? 5 + Math.random() * 5 : 1.2 + Math.random() * 1.8
    seeds[i] = Math.random()
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(places, 3))
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
  return geometry
}
