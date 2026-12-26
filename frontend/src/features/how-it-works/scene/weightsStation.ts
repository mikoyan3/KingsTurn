// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// What "weighed in layers" means (design 12.2), as in the prototype: a layer multiplies each token's
// numbers by its table of weights and adds them up, which gives new numbers; the next layer does the
// same with its own weights. The values are shades, never digits, because KingsTurn cannot see
// GPT-4.1 mini's. It is one file because the shader draws the grid that the plates leave room for.
import * as THREE from 'three'
import type { SceneWords } from '../sceneContract.ts'
import { shownToken } from '../shownToken.ts'
import type { Look } from './colours.ts'
import { drawnTexture, HEADING, SANS } from './textures.ts'
import { setNumber, setTexture } from './uniforms.ts'

/** The last tokens of the turn message, and how many numbers stand for each. */
const ROWS = 6
const COLUMNS = 8
const CELLS = ROWS * COLUMNS

/** Once the first layer is done the next ones follow: seconds per layer, and the pauses in it. */
const CYCLE = { seconds: 4.6, holdBefore: 1.2, holdAfter: 1 }
/** After so many layers the count starts again. */
const LAYERS = 12
/** The part of the first layer's work in which cells are filled: a breath before and after. */
const FILLING = { from: 0.06, share: 0.88 }

/** The arc the plates stand on: its radius, and how far before the piece's axis its middle is. */
const ARC_RADIUS = 3.1
const ARC_FRONT = 2.15
/** The plates with tokens, and the one with weights between them, in scene units. */
const TOKEN_PLATE = { width: 1.24, height: 1.16 }
const WEIGHTS_PLATE = { width: 1.08, height: 1.16 }
/** Where the parts stand along the arc and above the middle of the gap, in scene units. */
const PLACE = { plate: 1.53, symbol: 0.76, y: 0.14, symbolY: 0.16, footerY: -0.74 }
const SYMBOL_SIZE = 0.3
const FOOTER = { width: 3.3, height: 0.32 }
/** The weights of later layers stand behind the plate, each a little higher, farther and fainter. */
const LATER_LAYERS = [
  { shift: 0.08, depth: -0.18, opacity: 0.6 },
  { shift: 0.16, depth: -0.36, opacity: 0.32 },
]
/** Over the piece, under the chips; the later layers' plates under this. */
const RENDER_ORDER = 18

/** A plate's canvas, in pixels. */
const CANVAS = {
  width: 640,
  margin: 28,
  title: { y: 70, font: `700 54px ${HEADING}` },
  /** In two lines: at the smallest window one line would be 8px high (design 12.1 asks for 11). */
  note: { y: 118, lineHeight: 48, font: `500 46px ${SANS}` },
  token: { width: 132, space: 14, font: `600 40px ${SANS}` },
  gridTop: 190,
  gridBottom: 24,
  corner: 34,
}
/** The thin edge of every plate, in canvas pixels. */
const EDGE = 3

/** What a plate shows, as the shader knows it. */
const KIND = { numbers: 0, weights: 1, result: 2 }

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap; uniform vec4 uGrid; uniform vec2 uCells; uniform float uKind;
uniform float uSeed; uniform float uFill; uniform float uActive; uniform float uPresence;
uniform vec3 uLowest; uniform vec3 uHighest; uniform vec3 uMark;
varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec4 plate = texture2D(uMap, vUv);
  vec3 colour = plate.rgb;
  vec2 grid = (vUv - uGrid.xy) / (uGrid.zw - uGrid.xy);
  if (grid.x >= 0.0 && grid.x <= 1.0 && grid.y >= 0.0 && grid.y <= 1.0) {
    vec2 cells = grid * uCells;
    vec2 cell = floor(cells);
    cell.y = uCells.y - 1.0 - cell.y;
    vec2 f = fract(cells);
    float inner = step(0.1, f.x) * step(f.x, 0.9) * step(0.12, f.y) * step(f.y, 0.88);
    float frame = (1.0 - step(0.04, f.x) * step(f.x, 0.96) * step(0.05, f.y) * step(f.y, 0.95)) * (1.0 - inner);
    float value = hash(cell + uSeed * 17.0);
    float index = cell.y * uCells.x + cell.x;
    float current = floor(uFill);
    float written = 1.0;
    if (uKind > 1.5) {
      written = step(index + 0.5, uFill + 0.001);
      // A number not yet written is an empty place.
      colour = mix(colour, uLowest, inner * (1.0 - written) * 0.55);
    }
    colour = mix(colour, mix(uLowest, uHighest, 0.1 + 0.9 * value), inner * written);
    // Worked on now: a token's row, a column of weights, and the number they give.
    float mark = uKind < 0.5
      ? step(abs(cell.y - floor(current / uCells.x)), 0.5)
      : uKind < 1.5
        ? step(abs(cell.x - mod(current, uCells.x)), 0.5)
        : step(abs(index - current), 0.5);
    colour = mix(colour, uMark, mark * uActive * (frame * 0.95 + inner * 0.22));
  }
  gl_FragColor = vec4(colour, plate.a * uPresence);
}`

/** Where the weights station has got at a moment. */
interface WeightsState {
  /** How far the first layer has got, from 0 to 1. */
  work: number
  presence: number
  /** Seconds of the scene's clock. */
  clock: number
  /** Whether the next layers follow; not with reduced motion (design 11.4). */
  repeats: boolean
}

type PlateMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
type FlatMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>

/** Everything that is drawn anew with another theme. */
interface Parts {
  numbers: PlateMesh
  weights: PlateMesh
  /** The words of the weights plate, which change with the layer. */
  weightsMap: THREE.Texture
  result: PlateMesh
  /** The symbols and the footer, with their full opacity. */
  flat: { mesh: FlatMesh; opacity: number }[]
}

export class WeightsStation {
  readonly group = new THREE.Group()
  private readonly tokens: readonly string[]
  private readonly words: SceneWords['weights']
  private look: Look
  private parts: Parts
  /** Every texture that is drawn now. */
  private readonly textures = new Set<THREE.Texture>()
  private layer = 1
  /** When the first layer was done, on the scene's clock, or `null` before that. */
  private repeatsSince: number | null = null

  constructor(tokens: readonly string[], words: SceneWords['weights'], look: Look) {
    this.tokens = tokens.slice(-ROWS)
    this.words = words
    this.look = look
    this.parts = this.build()
  }

  /** Draws the plates again: another theme, or the fonts have arrived (design 22). */
  redraw(look: Look): void {
    this.dispose()
    this.group.clear()
    this.look = look
    this.parts = this.build()
  }

  draw({ work, presence, clock, repeats }: WeightsState): void {
    this.group.visible = presence > 0.01
    if (!this.group.visible) {
      this.repeatsSince = null
      return
    }
    const { layer, fill } = this.progressAt(work, clock, repeats)
    this.showLayer(layer)
    const { numbers, weights, result } = this.parts
    // The new numbers of a layer are the token numbers of the next one: they share a seed.
    setNumber(numbers.material.uniforms.uSeed, layer - 1)
    setNumber(weights.material.uniforms.uSeed, 100 + layer)
    setNumber(result.material.uniforms.uSeed, layer)
    const active = fill > 0 && fill < CELLS ? 1 : 0
    for (const { material } of [numbers, weights, result]) {
      setNumber(material.uniforms.uFill, fill)
      setNumber(material.uniforms.uActive, active)
      setNumber(material.uniforms.uPresence, presence)
    }
    for (const { mesh, opacity } of this.parts.flat) mesh.material.opacity = presence * opacity
  }

  /** Frees what is drawn now; the group is empty of use after it. */
  dispose(): void {
    for (const texture of this.textures) texture.dispose()
    this.textures.clear()
    const { numbers, weights, result, flat } = this.parts
    for (const mesh of [numbers, weights, result, ...flat.map((part) => part.mesh)]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }

  /** The layer being weighed and how many of its new numbers are written. */
  private progressAt(
    work: number,
    clock: number,
    repeats: boolean,
  ): { layer: number; fill: number } {
    const done = THREE.MathUtils.clamp((work - FILLING.from) / FILLING.share, 0, 1)
    if (work < 1 || !repeats) {
      this.repeatsSince = null
      return { layer: 1, fill: done * CELLS }
    }
    this.repeatsSince ??= clock
    const elapsed = clock - this.repeatsSince
    const cycle = Math.floor(elapsed / CYCLE.seconds)
    const local = elapsed - cycle * CYCLE.seconds
    // The finished layer holds for a moment; then its new numbers become the next one's input.
    if (local <= CYCLE.holdBefore) return { layer: 1 + (cycle % LAYERS), fill: CELLS }
    const filling = CYCLE.seconds - CYCLE.holdBefore - CYCLE.holdAfter
    const share = Math.min(1, (local - CYCLE.holdBefore) / filling)
    return { layer: 1 + ((cycle + 1) % LAYERS), fill: share * CELLS }
  }

  /** Writes the layer's number on the weights plate. */
  private showLayer(layer: number): void {
    if (layer === this.layer) return
    this.layer = layer
    const { weights, weightsMap } = this.parts
    weightsMap.dispose()
    this.textures.delete(weightsMap)
    this.parts.weightsMap = this.weightsTexture()
    setTexture(weights.material.uniforms.uMap, this.parts.weightsMap)
  }

  private build(): Parts {
    const { numbers, result, footer } = this.words
    const later = LATER_LAYERS.map(({ shift, depth, opacity }, index) => {
      const mesh = this.flat(WEIGHTS_PLATE, this.blankTexture(WEIGHTS_PLATE))
      this.stand(mesh, { x: shift, y: PLACE.y + shift, depth })
      mesh.renderOrder = RENDER_ORDER - 1 - index
      return { mesh, opacity }
    })
    const times = this.flat({ width: SYMBOL_SIZE, height: SYMBOL_SIZE }, this.symbolTexture('×'))
    const equals = this.flat({ width: SYMBOL_SIZE, height: SYMBOL_SIZE }, this.symbolTexture('='))
    const line = this.flat(FOOTER, this.footerTexture(footer))
    this.stand(times, { x: -PLACE.symbol, y: PLACE.symbolY })
    this.stand(equals, { x: PLACE.symbol, y: PLACE.symbolY })
    this.stand(line, { x: 0, y: PLACE.footerY })
    const weightsMap = this.weightsTexture()
    const parts = {
      numbers: this.plate(
        TOKEN_PLATE,
        KIND.numbers,
        this.plateTexture(TOKEN_PLATE, numbers, this.tokens),
      ),
      weights: this.plate(WEIGHTS_PLATE, KIND.weights, weightsMap),
      weightsMap,
      result: this.plate(
        TOKEN_PLATE,
        KIND.result,
        this.plateTexture(TOKEN_PLATE, result, this.tokens),
      ),
      flat: [...later, ...[times, equals, line].map((mesh) => ({ mesh, opacity: 1 }))],
    }
    this.stand(parts.numbers, { x: -PLACE.plate, y: PLACE.y })
    this.stand(parts.weights, { x: 0, y: PLACE.y })
    this.stand(parts.result, { x: PLACE.plate, y: PLACE.y })
    return parts
  }

  /** Puts a part on the arc, facing outward. */
  private stand(
    mesh: THREE.Mesh,
    { x, y, depth = 0 }: { x: number; y: number; depth?: number },
  ): void {
    const angle = x / ARC_RADIUS
    const reach = ARC_RADIUS + depth
    mesh.position.set(Math.sin(angle) * reach, y, ARC_FRONT - ARC_RADIUS + Math.cos(angle) * reach)
    mesh.rotation.y = angle
    mesh.renderOrder = RENDER_ORDER
    this.group.add(mesh)
  }

  /** A plate with a grid of shades, whose words are on `texture`. */
  private plate(size: PlateSize, kind: number, texture: THREE.Texture): PlateMesh {
    const { plate } = this.look
    const { width, height } = canvasOf(size)
    const left = CANVAS.margin + (kind === KIND.weights ? 0 : CANVAS.token.width)
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: texture },
        // Left, bottom, right and top of the grid, as shares of the plate.
        uGrid: {
          value: new THREE.Vector4(
            left / width,
            CANVAS.gridBottom / height,
            1 - CANVAS.margin / width,
            1 - CANVAS.gridTop / height,
          ),
        },
        uCells: { value: new THREE.Vector2(COLUMNS, kind === KIND.weights ? COLUMNS : ROWS) },
        uKind: { value: kind },
        uSeed: { value: 0 },
        uFill: { value: 0 },
        uActive: { value: 0 },
        uPresence: { value: 0 },
        uLowest: { value: new THREE.Color(plate.lowest) },
        uHighest: { value: new THREE.Color(plate.highest) },
        uMark: { value: new THREE.Color(plate.mark) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    return new THREE.Mesh(new THREE.PlaneGeometry(size.width, size.height), material)
  }

  /** A part without numbers: what is on `map`, and nothing else. */
  private flat({ width, height }: PlateSize, map: THREE.Texture): FlatMesh {
    const material = new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    })
    return new THREE.Mesh(new THREE.PlaneGeometry(width, height), material)
  }

  /** The weights plate, with the number of the layer in its title. */
  private weightsTexture(): THREE.Texture {
    const { title, note } = this.words.weights
    return this.plateTexture(WEIGHTS_PLATE, { title: title(this.layer), note }, [])
  }

  /** A plate's frame, title, note, and the token at the start of each row. */
  private plateTexture(
    size: PlateSize,
    words: { title: string; note: string },
    tokens: readonly string[],
  ): THREE.Texture {
    const { plate } = this.look
    const canvas = canvasOf(size)
    return this.drawn(canvas, (context) => {
      frame(context, canvas, CANVAS.corner, this.look)
      context.fillStyle = plate.text
      context.font = CANVAS.title.font
      context.fillText(words.title, CANVAS.margin, CANVAS.title.y)
      context.fillStyle = plate.muted
      context.font = CANVAS.note.font
      // Every note has one comma, which is where it breaks.
      words.note.split(/(?<=,) /).forEach((line, index) => {
        context.fillText(line, CANVAS.margin, CANVAS.note.y + index * CANVAS.note.lineHeight)
      })
      context.font = CANVAS.token.font
      context.fillStyle = plate.text
      context.textAlign = 'right'
      context.textBaseline = 'middle'
      const rowHeight = (canvas.height - CANVAS.gridTop - CANVAS.gridBottom) / ROWS
      const right = CANVAS.margin + CANVAS.token.width - CANVAS.token.space
      tokens.forEach((token, row) => {
        context.fillText(shownToken(token), right, CANVAS.gridTop + rowHeight * (row + 0.5))
      })
    })
  }

  /** A texture that is freed with the station. */
  private drawn(...what: Parameters<typeof drawnTexture>): THREE.Texture {
    const texture = drawnTexture(...what)
    this.textures.add(texture)
    return texture
  }

  private blankTexture(size: PlateSize): THREE.Texture {
    const canvas = canvasOf(size)
    return this.drawn(canvas, (context) => {
      frame(context, canvas, CANVAS.corner, this.look)
    })
  }

  private symbolTexture(symbol: string): THREE.Texture {
    const size = 128
    return this.drawn({ width: size, height: size }, (context) => {
      context.fillStyle = this.look.plate.text
      context.font = `700 104px ${HEADING}`
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.fillText(symbol, size / 2, size / 2)
    })
  }

  /** The two lines under the plates, on a pill of their own. */
  private footerTexture({ title, note }: { title: string; note: string }): THREE.Texture {
    const { plate } = this.look
    const width = 1600
    const height = Math.round((width * FOOTER.height) / FOOTER.width)
    return this.drawn({ width, height }, (context) => {
      frame(context, { width, height }, height / 2, this.look)
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.fillStyle = plate.text
      context.font = `600 44px ${SANS}`
      context.fillText(title, width / 2, height * 0.32)
      context.fillStyle = plate.muted
      context.font = `500 38px ${SANS}`
      context.fillText(note, width / 2, height * 0.7)
    })
  }
}

/** A plate's size in scene units. */
interface PlateSize {
  width: number
  height: number
}

/** The canvas of a plate: always equally wide, so its words are equally large on their plate. */
function canvasOf({ width, height }: PlateSize): PlateSize {
  return { width: CANVAS.width, height: Math.round((CANVAS.width * height) / width) }
}

/** A solid plate with a thin edge. */
function frame(
  context: CanvasRenderingContext2D,
  { width, height }: PlateSize,
  corner: number,
  { plate }: Look,
): void {
  context.beginPath()
  context.roundRect(EDGE, EDGE, width - 2 * EDGE, height - 2 * EDGE, corner - EDGE)
  context.fillStyle = plate.fill
  context.fill()
  context.lineWidth = EDGE
  context.strokeStyle = plate.edge
  context.stroke()
}
