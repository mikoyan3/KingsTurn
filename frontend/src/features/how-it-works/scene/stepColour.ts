// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The colour of the step (design 6, 8.3, 11.3), which the point and the light in the gaps have, on its way
// from one of the three to another.
import * as THREE from 'three'
import { COLOURS, type Colour } from '../tour.ts'
import type { Look } from './colours.ts'
import { MovingNumber, type Span } from './motion.ts'

export class StepColour {
  /** How much of each colour is in it. They always move together, so that they add up to 1. */
  private readonly shares: Readonly<Record<Colour, MovingNumber>> = {
    blue: new MovingNumber(1),
    orange: new MovingNumber(0),
    green: new MovingNumber(0),
  }
  private readonly shades: Readonly<Record<Colour, THREE.Color>> = {
    blue: new THREE.Color(),
    orange: new THREE.Color(),
    green: new THREE.Color(),
  }
  private readonly part = new THREE.Color()

  /** When it has arrived, on the scene's clock; `-Infinity` while it does not change. */
  get ends(): number {
    return Math.max(...COLOURS.map((colour) => this.shares[colour].ends))
  }

  setLook({ carried }: Look): void {
    for (const colour of COLOURS) this.shades[colour].set(carried[colour])
  }

  /** Goes to `colour` from whatever it is at `clock`. */
  show(colour: Colour, clock: number, span: Span): void {
    if (this.shares[colour].heading === 1) return
    for (const id of COLOURS) this.shares[id].move(clock, { to: id === colour ? 1 : 0, ...span })
  }

  /** Is the colour it is on its way to at once. */
  finish(): void {
    for (const colour of COLOURS) this.shares[colour].finish()
  }

  /** Writes the colour at `clock` into `into`. */
  mix(clock: number, into: THREE.Color): void {
    into.setRGB(0, 0, 0)
    for (const colour of COLOURS)
      into.add(this.part.copy(this.shades[colour]).multiplyScalar(this.shares[colour].at(clock)))
  }
}
