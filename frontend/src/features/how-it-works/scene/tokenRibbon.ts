// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// A ribbon of token chips on an arc in front of the Queen (design 12.2), in reading order and wrapped
// into rows, as in the prototype. Every chip is drawn once into one texture and all of them are one
// instanced mesh: one mesh per chip cost 3 ms a frame (design 22). It is one file because the
// texture, the places and the shader share the layout of the chips.
import * as THREE from 'three'
import { shownToken } from '../shownToken.ts'
import type { ChipLook, Look } from './colours.ts'
import { between, LEAST_PRESENCE } from './motion.ts'
import { drawnTexture, SANS } from './textures.ts'
import { setNumber } from './uniforms.ts'

/** The arc: its radius, and how far in front of the piece's axis its middle stands. */
const ARC_RADIUS = 3.4
const ARC_FRONT = 2
/** Between two chips of a row, in scene units. */
const CHIP_SPACE = 0.02
/** Over the piece and its dust. */
const RENDER_ORDER = 20

/** The chips on their texture, in canvas pixels. */
const CHIP = {
  font: `600 38px ${SANS}`,
  height: 72,
  /** Between the edge and the text, at each end. */
  padding: 22,
  /** Around each chip, so that none bleeds into the next. */
  space: 6,
  inset: { x: 3, y: 5 },
  line: 3,
  /** The dashes of the hollow chip. */
  dashes: [9, 7],
  /** The hollow chip lets the piece shine through a little, but not so much that its text drowns. */
  hollowFill: 0.75,
}
const TEXTURE_WIDTH = 2048

/** How a flying chip starts, as a share of its place and size at home. */
const START = { across: 0.55, up: 0.6, scale: 0.6 }
/** How much a landing chip, and the hollow one, overshoots its size. */
const OVERSHOOT = { landing: 0.12, stop: 0.06 }
/** Chips in the air at the same time: a share of all of them, and never fewer than the least. */
const IN_THE_AIR = { share: 0.08, least: 3 }

const VERTEX = /* glsl */ `
attribute vec4 aRect; attribute float aOpacity;
varying vec2 vUv; varying float vOpacity;
void main() {
  vUv = vec2(mix(aRect.x, aRect.z, uv.x), mix(aRect.y, aRect.w, uv.y));
  vOpacity = aOpacity;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap; uniform float uPresence;
varying vec2 vUv; varying float vOpacity;
void main() {
  vec4 colour = texture2D(uMap, vUv);
  gl_FragColor = vec4(colour.rgb, colour.a * vOpacity * uPresence);
}`

interface RibbonOptions {
  tokens: readonly string[]
  /** The stop sequence, as a hollow dashed chip after the last token. */
  stopText?: string
  colour: 'blue' | 'orange'
  /** The longest a row gets along the arc, a chip's height and the space between rows. */
  rowLength: number
  chipHeight: number
  rowSpace: number
  /** How far the ribbon is turned around the piece, in radians. */
  turn: number
}

/** How far a ribbon has got, each from 0 to 1. */
interface RibbonState {
  /** The chips fly in one after another. */
  work: number
  /** How far the hollow chip has come. */
  stop: number
  presence: number
}

/** Where a chip stands on the texture, in canvas pixels. */
interface Spot {
  x: number
  y: number
  width: number
}

/** A chip at its place on the arc. */
interface Chip {
  home: THREE.Vector3
  angle: number
  width: number
}

export class TokenRibbon {
  readonly group = new THREE.Group()
  private readonly options: RibbonOptions
  private readonly texts: readonly string[]
  private drawn: {
    mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
    texture: THREE.Texture
    chips: readonly Chip[]
    opacities: THREE.InstancedBufferAttribute
  }
  /** What the chips' places were last computed for. */
  private placedFor: Pick<RibbonState, 'work' | 'stop'> | null = null

  constructor(options: RibbonOptions, look: Look) {
    this.options = options
    this.texts =
      options.stopText === undefined ? options.tokens : [...options.tokens, options.stopText]
    this.group.rotation.y = options.turn
    this.drawn = this.build(look)
  }

  /** Draws the chips again: another theme, or the fonts have arrived (design 22). */
  redraw(look: Look): void {
    this.dispose()
    this.group.remove(this.drawn.mesh)
    this.drawn = this.build(look)
    this.placedFor = null
  }

  draw({ work, stop, presence }: RibbonState): void {
    this.group.visible = presence > LEAST_PRESENCE
    if (!this.group.visible) return
    setNumber(this.drawn.mesh.material.uniforms.uPresence, presence)
    if (this.placedFor?.work === work && this.placedFor.stop === stop) return
    this.placedFor = { work, stop }
    this.placeChips(work, stop)
  }

  dispose(): void {
    const { mesh, texture } = this.drawn
    texture.dispose()
    mesh.geometry.dispose()
    mesh.material.dispose()
    mesh.dispose()
  }

  private build(look: Look): TokenRibbon['drawn'] {
    const { colour, stopText } = this.options
    const { texture, spots } = chipTexture(this.texts, look.chip[colour], stopText !== undefined)
    const chips = this.layOut(spots)
    const { width, height } = textureSize(spots)
    // Each chip's rectangle on the texture: left, bottom, right, top, from 0 to 1.
    const rects = spots.flatMap((spot) => [
      spot.x / width,
      1 - (spot.y + CHIP.height) / height,
      (spot.x + spot.width) / width,
      1 - spot.y / height,
    ])
    const geometry = new THREE.PlaneGeometry(1, 1)
    geometry.setAttribute('aRect', new THREE.InstancedBufferAttribute(new Float32Array(rects), 4))
    const opacities = new THREE.InstancedBufferAttribute(new Float32Array(chips.length), 1)
    opacities.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('aOpacity', opacities)
    const material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texture }, uPresence: { value: 1 } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.InstancedMesh(geometry, material, chips.length)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.renderOrder = RENDER_ORDER
    this.group.add(mesh)
    return { mesh, texture, chips, opacities }
  }

  /** Wraps the chips into centred rows along the arc. */
  private layOut(spots: readonly Spot[]): Chip[] {
    const { rowLength, chipHeight, rowSpace } = this.options
    const rows: number[][] = [[]]
    let length = 0
    for (const spot of spots) {
      const width = (spot.width * chipHeight) / CHIP.height
      if (length > 0 && length + width > rowLength) {
        rows.push([])
        length = 0
      }
      rows.at(-1)?.push(width)
      length += width + CHIP_SPACE
    }
    const rowHeight = chipHeight + rowSpace
    return rows.flatMap((row, index) => {
      const y = ((rows.length - 1) / 2 - index) * rowHeight
      let x = -(row.reduce((sum, width) => sum + width + CHIP_SPACE, -CHIP_SPACE) / 2)
      return row.map((width) => {
        const angle = (x + width / 2) / ARC_RADIUS
        x += width + CHIP_SPACE
        const home = new THREE.Vector3(
          Math.sin(angle) * ARC_RADIUS,
          y,
          ARC_FRONT - ARC_RADIUS + Math.cos(angle) * ARC_RADIUS,
        )
        return { home, angle, width }
      })
    })
  }

  /** Puts every chip where it is after `work`: each flies out from the axis and lands in its place. */
  private placeChips(work: number, stop: number): void {
    const { mesh, chips, opacities } = this.drawn
    const { tokens, chipHeight } = this.options
    const inTheAir = Math.max(IN_THE_AIR.least, tokens.length * IN_THE_AIR.share)
    const up = new THREE.Vector3(0, 1, 0)
    const matrix = new THREE.Matrix4()
    const place = new THREE.Vector3()
    const turn = new THREE.Quaternion()
    const size = new THREE.Vector3()
    chips.forEach(({ home, angle, width }, index) => {
      const isStop = index >= tokens.length
      const flown = isStop
        ? stop
        : THREE.MathUtils.clamp((work * (tokens.length + inTheAir) - index) / inTheAir, 0, 1)
      const eased = isStop ? 1 : THREE.MathUtils.smoothstep(flown, 0, 1)
      const overshoot = isStop ? OVERSHOOT.stop : OVERSHOOT.landing
      // A chip that has not come yet has no size, so that the pointer does not find it either.
      const scale =
        flown === 0
          ? 0
          : between(START.scale, 1, eased) *
            (1 + overshoot * Math.max(0, Math.sin(flown * Math.PI)))
      place.set(
        home.x * between(START.across, 1, eased),
        home.y * between(START.up, 1, eased),
        home.z * between(START.across, 1, eased),
      )
      turn.setFromAxisAngle(up, angle)
      size.set(width * scale, chipHeight * scale, 1)
      mesh.setMatrixAt(index, matrix.compose(place, turn, size))
      opacities.setX(index, isStop ? stop : eased)
    })
    mesh.instanceMatrix.needsUpdate = true
    // Where the pointer looks for the chips: worked out anew when it is next asked for.
    mesh.boundingSphere = null
    opacities.needsUpdate = true
  }
}

/** The texture that holds all chips: as high as their rows need. */
function textureSize(spots: readonly Spot[]): { width: number; height: number } {
  const last = spots.at(-1)
  const height = (last?.y ?? 0) + CHIP.height + CHIP.space
  return { width: TEXTURE_WIDTH, height }
}

/** Draws every chip once: a solid pill with a thin edge and plain text; the stop sequence hollow. */
function chipTexture(
  texts: readonly string[],
  look: ChipLook,
  lastIsHollow: boolean,
): { texture: THREE.Texture; spots: Spot[] } {
  const spots = chipSpots(texts)
  const texture = drawnTexture(textureSize(spots), (context) => {
    context.font = CHIP.font
    context.textBaseline = 'middle'
    context.lineWidth = CHIP.line
    context.strokeStyle = look.edge
    spots.forEach(({ x, y, width }, index) => {
      const isHollow = lastIsHollow && index === spots.length - 1
      const height = CHIP.height - 2 * CHIP.inset.y
      context.beginPath()
      context.roundRect(
        x + CHIP.inset.x,
        y + CHIP.inset.y,
        width - 2 * CHIP.inset.x,
        height,
        height / 2,
      )
      context.fillStyle = look.fill
      context.globalAlpha = isHollow ? CHIP.hollowFill : 1
      context.fill()
      context.globalAlpha = 1
      context.setLineDash(isHollow ? CHIP.dashes : [])
      context.stroke()
      context.fillStyle = isHollow ? look.edge : look.text
      context.fillText(shownToken(texts[index] ?? ''), x + CHIP.padding, y + CHIP.height / 2 + 1)
    })
  })
  return { texture, spots }
}

/** Measures the chips' texts and gives each its place on the texture, row by row. */
function chipSpots(texts: readonly string[]): Spot[] {
  const context = document.createElement('canvas').getContext('2d')
  if (context !== null) context.font = CHIP.font
  let x = 0
  let y = 0
  return texts.map((text) => {
    const measured = context?.measureText(shownToken(text)).width ?? 0
    const width = Math.ceil(measured) + 2 * CHIP.padding
    if (x + width > TEXTURE_WIDTH) {
      x = 0
      y += CHIP.height + CHIP.space
    }
    const spot = { x, y, width }
    x += width + CHIP.space
    return spot
  })
}
