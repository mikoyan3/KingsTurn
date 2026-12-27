// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The channels between the pieces (design 8.4, 9), as in the prototype: thin tubes with light running
// through them in the direction of travel. At a closed piece the one the point came through shows, its
// first part gone in the dark; on the way to a piece it is there whole, and so are both of the round trip and
// all among the six pieces.
import * as THREE from 'three'
import type { CardId, Colour } from '../tour.ts'
import { CHANNEL_IDS, CHANNELS, channelCurve, type ChannelId } from './channelWays.ts'
import type { Look } from './colours.ts'
import { drawAlways } from './drawAlways.ts'
import { AT_ONCE, fade, LEAST_PRESENCE, MovingNumber } from './motion.ts'
import { finishesFirst, TIMES, type Movement } from './movement.ts'
import { lightingOf } from './opening.ts'
import { hitMesh } from './picking.ts'
import { setColour, setNumber } from './uniforms.ts'
import type { Resting } from './views.ts'

const TUBE = { radius: 0.035, along: 260, around: 10 }
/** The tube is only a few pixels wide: a click this close to its middle counts too. */
const HIT = { radius: 0.12, along: 60, around: 6 }
/** Its first part, unless the channel is whole, is too faint to be clicked: so many of the {@link HIT} pieces of its way. */
const HIT_FROM = 12
/** How whole the channel is when its first part can be clicked. */
const CLICKABLE_FROM = 0.5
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

/** A tube around a line that can be hit, wider than the channel. */
function hitTube(line: THREE.Vector3[]): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(line)
  return hitMesh(new THREE.TubeGeometry(curve, HIT.along, HIT.radius, HIT.around))
}

class Channel {
  /** What a click on the channel hits: its first part, only while the channel is whole, and the rest. */
  readonly hits: { first: THREE.Mesh; rest: THREE.Mesh }
  readonly group = new THREE.Group()
  readonly presence = new MovingNumber(0)
  readonly wholeness = new MovingNumber(0)
  private readonly colour: Colour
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
    drawAlways(this.tube)
    const line = curve.getSpacedPoints(HIT.along)
    this.hits = {
      first: hitTube(line.slice(0, HIT_FROM + 1)),
      rest: hitTube(line.slice(HIT_FROM)),
    }
    this.group.add(this.tube, this.hits.first, this.hits.rest)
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
    this.hits.first.visible = wholeness > CLICKABLE_FROM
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
    'model-tools': new Channel('model-tools'),
    'tools-model': new Channel('tools-model'),
    'tools-rules': new Channel('tools-rules'),
    'rules-referee': new Channel('rules-referee'),
  }
  /** The card a click on a channel opens in the view that shows. */
  private card: CardId = 'channel'

  constructor(scene: THREE.Scene, look: Look) {
    for (const [, { group }] of this.all) scene.add(group)
    this.setLook(look)
  }

  /**
   * What a click can hit: a channel opens the card about channels, or in the round trip the one about it
   * (design 7.2). It changes with the view.
   */
  get parts(): (readonly [THREE.Object3D, CardId])[] {
    return this.all.flatMap(([, { hits }]) => [
      [hits.first, this.card] as const,
      [hits.rest, this.card] as const,
    ])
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

  /**
   * Shows the channels of a view and hides the others. One the point goes through is whole meanwhile;
   * afterwards it stays whole only between pieces that both show.
   */
  show({ channels, shot }: Resting, movement: Movement, clock: number): void {
    if (finishesFirst(movement)) this.finish()
    this.card = shot === 'pair' ? 'loop' : 'channel'
    const { channelIn, channelOut, channelStartOut, crossing } = TIMES[movement]
    const whole = shot === 'piece' ? 0 : 1
    for (const id of channels) {
      const { presence, wholeness } = this.channels[id]
      if (crossing !== null)
        wholeness.move(clock, { to: 1, ...AT_ONCE }, { to: whole, ...channelStartOut })
      else if (wholeness.heading !== whole) {
        // One that comes has its form from the start; one that is there changes before the reader's eyes.
        const isThere = presence.at(clock) > LEAST_PRESENCE
        wholeness.move(clock, { to: whole, ...(isThere ? channelIn : AT_ONCE) })
      }
    }
    for (const [id, { presence }] of this.all)
      fade(presence, channels.includes(id), { clock, comes: channelIn, goes: channelOut })
  }

  /**
   * In the opening sequence a channel comes as the piece it starts at lights up, and goes with the others.
   * Called after the sequence's movement was shown.
   */
  lightUp(clock: number): void {
    const { channelIn, channelOut } = TIMES.opening
    for (const [id, { presence }] of this.all) {
      const lighting = lightingOf(CHANNELS[id].from)
      if (lighting === null) continue
      presence.move(
        clock,
        { to: 0, ...AT_ONCE },
        { to: 1, delay: lighting.delay, duration: channelIn.duration },
        { to: 0, ...channelOut },
      )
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
