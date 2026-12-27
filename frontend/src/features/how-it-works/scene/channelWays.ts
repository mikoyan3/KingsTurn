// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// Where the channels between the pieces run (design 8.4), copied from the reference geometry
// (docs/thesis/prototypes/how-it-works/reference/geometry.mjs): out of the top of one piece, over,
// straight down between the two and into the gate of the next. The tube and the point follow the same
// curve.
import * as THREE from 'three'
import type { Colour, WholeId } from '../tour.ts'
import { gateDirection, PLACES } from './framings.ts'
import { GATE_GAP, gatePlace, SHAPES } from './profiles.ts'

export const CHANNEL_IDS = [
  'position-setup',
  'setup-model',
  'model-tools',
  'tools-model',
  'tools-rules',
  'rules-referee',
] as const
export type ChannelId = (typeof CHANNEL_IDS)[number]

interface ChannelWay {
  from: WholeId
  to: WholeId
  colour: Colour
  /** How high its top is above the higher of the two pieces; below it when negative. */
  lift: number
  /** How far outside the gate it comes down. */
  drop: number
  /** How far it bows towards the reader, or away when negative: two channels run between the Queen and the Knight. */
  side: number
}

export const CHANNELS: Readonly<Record<ChannelId, ChannelWay>> = {
  'position-setup': {
    from: 'position',
    to: 'setup',
    colour: 'blue',
    lift: 0.9,
    drop: 1.15,
    side: 0,
  },
  'setup-model': { from: 'setup', to: 'model', colour: 'blue', lift: 0.9, drop: 1.1, side: 0 },
  'model-tools': { from: 'model', to: 'tools', colour: 'orange', lift: 0.9, drop: 0.75, side: 0.9 },
  'tools-model': { from: 'tools', to: 'model', colour: 'blue', lift: -0.3, drop: 0.75, side: -0.9 },
  'tools-rules': { from: 'tools', to: 'rules', colour: 'orange', lift: 0.9, drop: 1.15, side: 0 },
  'rules-referee': {
    from: 'rules',
    to: 'referee',
    colour: 'green',
    lift: 0.9,
    drop: 1.1,
    side: 0,
  },
}

/** The channel from one piece to another, or `null` where there is none. */
export function channelBetween(from: WholeId, to: WholeId): ChannelId | null {
  return CHANNEL_IDS.find((id) => CHANNELS[id].from === from && CHANNELS[id].to === to) ?? null
}

/** The channel by which the story first arrives at a piece, or `null` at the Pawn, where it begins. */
export function channelInto(to: WholeId): ChannelId | null {
  const [from] = SHAPES[to].entriesFrom
  return typeof from === 'string' ? channelBetween(from, to) : null
}

/** Where a way out of a closed piece begins: at its exit, or on top of the King, who has none. */
export function exitHeight(whole: WholeId): number {
  return SHAPES[whole].exit?.y ?? PLACES[whole].height
}

/** Where it starts above the exit and ends outside the foot. */
const END_GAP = 0.02
/** It rises straight up so far before it turns to the side. */
const STRAIGHT_UP = 0.55
/** The heights of its way down, as shares of its top, and of its turn into the gate. */
const DOWN = { high: 0.72, low: 0.3 }
/** The turn into the gate: how far outside it, as a share of the drop, and how high. */
const TURN = { share: 0.55, y: 0.28 }
/** How much of its bow it has at its top and in its turn; on its way down it has all of it. */
const BOW = { top: 0.5, turn: 0.4 }

/** The middle line of a channel, in the world, between two closed pieces. */
export function channelCurve(id: ChannelId): THREE.CatmullRomCurve3 {
  const { from, to, lift, drop, side } = CHANNELS[id]
  const start = PLACES[from]
  const end = PLACES[to]
  const exit = exitHeight(from) + END_GAP
  const direction = gateDirection(to, from)
  /** The place so far outside the foot, in front of the gate. */
  const outside = (distance: number) => {
    const { x, y, z } = gatePlace(SHAPES[to].foot, direction, distance - GATE_GAP)
    return { x: end.x + x, y, z: end.z + z }
  }
  const down = outside(END_GAP + drop)
  const turn = outside(END_GAP + drop * TURN.share)
  const gate = outside(END_GAP)
  const top = Math.max(start.height, end.height) + lift
  const points = [
    new THREE.Vector3(start.x, exit, start.z),
    new THREE.Vector3(start.x, exit + STRAIGHT_UP, start.z),
    new THREE.Vector3((start.x + down.x) / 2, top, (start.z + down.z) / 2 + side * BOW.top),
    new THREE.Vector3(down.x, top * DOWN.high, down.z + side),
    new THREE.Vector3(down.x, top * DOWN.low, down.z + side),
    new THREE.Vector3(turn.x, TURN.y, turn.z + side * BOW.turn),
    new THREE.Vector3(gate.x, gate.y, gate.z),
  ]
  return new THREE.CatmullRomCurve3(points, false, 'centripetal')
}
