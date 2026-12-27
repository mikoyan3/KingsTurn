// @vitest-environment node
// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The channels between the pieces (design 8.4, 9 and 11.3, #301): where each runs, and when it shows.
// How they look is judged by eye: nothing is drawn.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { SceneView } from '../sceneContract.ts'
import type { How, StepId } from '../tour.ts'
import { Channels } from './channels.ts'
import { CHANNEL_IDS, CHANNELS, channelCurve } from './channelWays.ts'
import { LOOKS } from './colours.ts'
import { movementOf } from './movement.ts'
import { builtShape } from './profiles.ts'
import { restingOf } from './views.ts'

/** The channels, shown one view after the other as the scene does it. */
function channelsAt(first: StepId) {
  const channels = new Channels(new THREE.Scene(), LOOKS.dark)
  let view: SceneView | null = null
  function show(step: StepId, how: How, clock: number, mode: SceneView['mode'] = 'step'): void {
    const next = { step, mode }
    channels.show(restingOf(next), movementOf(view, next, how), clock)
    view = next
  }
  show(first, 'jump', 0)
  return { channels, show }
}

/** Which channels show at `clock`, but for what is left of one by rounding. */
const shownAt = (channels: Channels, clock: number) =>
  CHANNEL_IDS.filter((id) => channels.stateAt(id, clock).presence > 1e-6)

describe('a channel', () => {
  // By hand from design 8.1 and 8.4: 0.02 above the exit of one piece, and 0.02 outside the foot of the
  // next one, 0.155 above the floor, on the side of the first.
  it.each([
    ['position-setup', { x: -13.5, y: 3.72, z: 2 }, { x: -9.529, y: 0.155, z: 1.044 }],
    ['setup-model', { x: -8.1, y: 5.14, z: 0.7 }, { x: -4.307, y: 0.155, z: 0.208 }],
    ['model-tools', { x: -2.7, y: 5.845, z: 0 }, { x: 1.18, y: 0.155, z: 0 }],
  ] as const)('%s runs from the exit of one piece to the gate of the next', (id, from, to) => {
    const curve = channelCurve(id)

    expect(curve.getPoint(0).distanceTo(new THREE.Vector3(from.x, from.y, from.z))).toBeCloseTo(
      0,
      2,
    )
    expect(curve.getPoint(1).distanceTo(new THREE.Vector3(to.x, to.y, to.z))).toBeCloseTo(0, 2)
  })

  it('from the Queen to the Knight bows towards the reader, to leave room for the way back', () => {
    // It comes down 0.9 in front of the straight line between the two (design 8.4).
    const depths = channelCurve('model-tools')
      .getSpacedPoints(200)
      .map(({ z }) => z)

    expect(Math.max(...depths)).toBeGreaterThan(0.9)
    expect(Math.max(...depths)).toBeLessThan(1)
  })

  it.each(CHANNEL_IDS)('%s has the colour of the exit it starts at', (id) => {
    const { from, colour } = CHANNELS[id]

    expect(builtShape(from).exit?.colour).toBe(colour)
  })
})

describe('the channels at rest', () => {
  it.each([
    ['position-start', []],
    ['position-message', []],
    ['setup-arrive', ['position-setup']],
    ['setup-instructions', []],
    ['model-arrive', ['setup-model']],
    ['model-request', []],
    ['tools-arrive', ['model-tools']],
    ['tools-readable', []],
    ['tools-answer', []],
  ] as const)(
    'at %s are the one the point came through at a closed piece, else none',
    (step, ids) => {
      const { channels } = channelsAt(step)

      expect(shownAt(channels, 0)).toEqual(ids)
      for (const id of ids) expect(channels.stateAt(id, 0)).toEqual({ presence: 1, wholeness: 0 })
    },
  )

  it('are none while the reader looks inside, and the one is back after it', () => {
    const { channels, show } = channelsAt('setup-arrive')

    show('setup-arrive', 'settle', 0, 'inside')
    expect(shownAt(channels, 0.4)).toEqual([])

    show('setup-arrive', 'settle', 5)
    expect(channels.stateAt('position-setup', 6.4).presence).toBeCloseTo(1, 6)
  })
})

describe('the channel on the way to the next piece', () => {
  it('is there whole while the point is in it, and its first part fades away at the end', () => {
    const { channels, show } = channelsAt('setup-prompt')

    show('model-arrive', 'travel', 0)

    expect(shownAt(channels, 1)).toEqual([])
    for (const clock of [1.6, 2.5, 3.4]) {
      expect(shownAt(channels, clock)).toEqual(['setup-model'])
      expect(channels.stateAt('setup-model', clock).presence).toBeCloseTo(1, 6)
      expect(channels.stateAt('setup-model', clock).wholeness).toBeCloseTo(1, 6)
    }
    expect(channels.stateAt('setup-model', 4).wholeness).toBeCloseTo(0, 6)
    expect(channels.ends).toBeCloseTo(4, 6)
  })

  it('goes as the piece opens when Next comes on the way', () => {
    const { channels, show } = channelsAt('setup-prompt')
    show('model-arrive', 'travel', 0)

    show('model-tokens', 'travel', 2)

    expect(channels.stateAt('setup-model', 2)).toEqual({ presence: 1, wholeness: 0 })
    expect(shownAt(channels, 2.4)).toEqual([])
  })

  it('is at rest at once when motion is reduced', () => {
    const { channels, show } = channelsAt('setup-prompt')
    show('model-arrive', 'travel', 0)

    channels.finish()

    expect(channels.stateAt('setup-model', 0.1)).toEqual({ presence: 1, wholeness: 0 })
    expect(channels.ends).toBe(-Infinity)
  })
})
