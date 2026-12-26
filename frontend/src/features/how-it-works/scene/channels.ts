// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The channels between the pieces (design 8.4, 9), as in the prototype: thin tubes with light running
// through them in the direction of travel. At a closed piece the one the point came through shows, its
// first part gone in the dark; on the way to a piece it is there whole.
import * as THREE from 'three'
import type { CardId } from '../tour.ts'
import { CHANNEL_IDS, CHANNELS, channelCurve, type ChannelId } from './channelWays.ts'
import type { Look } from './colours.ts'
import { LEAST_PRESENCE, MovingNumber } from './motion.ts'
import { finishesFirst, TIMES, type Movement } from './movement.ts'
import { hitMesh } from './picking.ts'
import { setColour, setNumber } from './uniforms.ts'
import type { Resting } from './views.ts'

const TUBE = { radius: 0.035, along: 260, around: 10 }
/** The tube is only a few pixels wide: a click this close to its middle counts too. */
const HIT = { radius: 0.12, along: 60, around: 6 }
/** Its first part is too faint at rest to be clicked: so many of the {@link HIT} pieces of its way. */
const HIT_FROM = 12
/** Over the piece, under the plates and the point. */
const RENDER_ORDER = 10

const VERTEX = /* glsl */ `
varying float vAlong; varying float vFacing;
void main() {
  vAlong = uv.x;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vFacing = abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz)));
  gl_Position = projectionMatrix * view;
}`

// The first 45% of the way fades away into the dark, unless the channel is whole (design 9). Where it
// does not glow, in the light theme, it is ink of one strength without pulses.
const FRAGMENT = /* glsl */ `
uniform vec3 uColour; uniform float uOpacity; uniform float uTime; uniform float uGlow;
uniform float uWholeness;
varying float vAlong; varying float vFacing;
void main() {
  float start = mix(smoothstep(0.0, 0.45, vAlong), 1.0, uWholeness);
  float pulse = smoothstep(0.86, 1.0, fract(vAlong * 14.0 - uTime * 0.6));
  float rim = pow(clamp(1.0 - vFacing, 0.0, 1.0), 1.5);
  float glowing = (0.28 + 0.72 * pulse) * (0.35 + 0.65 * rim);
  float alpha = start * uOpacity * mix(0.85, glowing, uGlow);
  gl_FragColor = vec4(uColour * mix(1.0, 0.6 + 1.6 * pulse, uGlow), alpha);
}`

/** How visible a channel is, and how much of its first part, both from 0 to 1. */
interface ChannelState {
  presence: number
  wholeness: number
}

class Channel {
  /** What a click on the channel hits. */
  readonly hit: THREE.Mesh
  readonly group = new THREE.Group()
  readonly presence = new MovingNumber(0)
  readonly wholeness = new MovingNumber(0)
  private readonly colour: 'blue' | 'orange'
  private readonly tube: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>
  private opacity = 0

  constructor(id: ChannelId) {
    this.colour = CHANNELS[id].colour
    const curve = channelCurve(id)
    this.tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, TUBE.along, TUBE.radius, TUBE.around),
      new THREE.ShaderMaterial({
        uniforms: {
          uColour: { value: new THREE.Color() },
          uOpacity: { value: 0 },
          uTime: { value: 0 },
          uGlow: { value: 0 },
          uWholeness: { value: 0 },
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.tube.renderOrder = RENDER_ORDER
    // Also drawn where the camera does not look, so that the graphics card has it from the start.
    this.tube.frustumCulled = false
    const seen = new THREE.CatmullRomCurve3(curve.getSpacedPoints(HIT.along).slice(HIT_FROM))
    this.hit = hitMesh(new THREE.TubeGeometry(seen, HIT.along, HIT.radius, HIT.around))
    this.group.add(this.tube, this.hit)
    this.group.visible = false
  }

  setLook({ carried, channel }: Look): void {
    this.opacity = channel.opacity
    const { material } = this.tube
    setColour(material.uniforms.uColour, carried[this.colour])
    setNumber(material.uniforms.uGlow, channel.glows ? 1 : 0)
    material.blending = channel.glows ? THREE.AdditiveBlending : THREE.NormalBlending
    material.needsUpdate = true
  }

  stateAt(clock: number): ChannelState {
    return { presence: this.presence.at(clock), wholeness: this.wholeness.at(clock) }
  }

  draw({ presence, wholeness }: ChannelState, seconds: number): void {
    this.group.visible = presence > LEAST_PRESENCE
    const { uniforms } = this.tube.material
    setNumber(uniforms.uOpacity, this.opacity * presence)
    setNumber(uniforms.uWholeness, wholeness)
    setNumber(uniforms.uTime, seconds)
  }
}

export class Channels {
  private readonly channels: Readonly<Record<ChannelId, Channel>> = {
    'position-setup': new Channel('position-setup'),
    'setup-model': new Channel('setup-model'),
  }

  constructor(scene: THREE.Scene, look: Look) {
    for (const [, { group }] of this.all) scene.add(group)
    this.setLook(look)
  }

  /** What a click can hit: every channel opens the card about channels (design 7.2). */
  get parts(): (readonly [THREE.Object3D, CardId])[] {
    return this.all.map(([, { hit }]) => [hit, 'channel'])
  }

  /** When the last movement is over, on the scene's clock; `-Infinity` while none runs. */
  get ends(): number {
    return Math.max(...this.all.flatMap(([, one]) => [one.presence.ends, one.wholeness.ends]))
  }

  private get all(): (readonly [ChannelId, Channel])[] {
    return CHANNEL_IDS.map((id) => [id, this.channels[id]])
  }

  setLook(look: Look): void {
    for (const [, channel] of this.all) channel.setLook(look)
  }

  stateAt(id: ChannelId, clock: number): ChannelState {
    return this.channels[id].stateAt(clock)
  }

  /** Shows the channel of a view and hides the others; on the way to its piece it is whole. */
  show({ channel }: Resting, movement: Movement, clock: number): void {
    if (finishesFirst(movement)) this.finish()
    const { channelIn, channelOut, channelStartOut } = TIMES[movement]
    for (const [id, { presence, wholeness }] of this.all) {
      const visible = id === channel ? 1 : 0
      if (presence.heading !== visible)
        presence.move(clock, { to: visible, ...(visible === 1 ? channelIn : channelOut) })
      if (movement === 'next-piece' && visible === 1)
        wholeness.move(clock, { to: 1, delay: 0, duration: 0 }, { to: 0, ...channelStartOut })
    }
  }

  /** Every movement under way is at its end at once. */
  finish(): void {
    for (const [, { presence, wholeness }] of this.all) {
      presence.finish()
      wholeness.finish()
    }
  }

  /** Shows every channel until the next {@link draw}, wherever the camera looks. */
  prepare(): void {
    for (const [, { group }] of this.all) group.visible = true
  }

  /** Sets every channel as it is at `clock`; with reduced motion no pulse runs (design 11.4). */
  draw(clock: number, { reducedMotion }: { reducedMotion: boolean }): void {
    for (const [, channel] of this.all)
      channel.draw(channel.stateAt(clock), reducedMotion ? 0 : clock)
  }
}
