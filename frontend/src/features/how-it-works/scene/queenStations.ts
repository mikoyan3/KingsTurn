// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The Queen's three stations (design 6.4, 12.2): the turn message cut into tokens, the weights, and
// the answer written token by token. This module says which of them show and how far each has got;
// the ribbons and the weights station draw themselves.
import type * as THREE from 'three'
import { STATION_IDS, type SceneOptions, type StationId } from '../sceneContract.ts'
import type { Look } from './colours.ts'
import { PLACES } from './framings.ts'
import { MovingNumber } from './motion.ts'
import { finishesFirst, STATION_WORK, TIMES, travels, type Movement } from './movement.ts'
import { gapMiddle, QUEEN } from './profiles.ts'
import { TokenRibbon } from './tokenRibbon.ts'
import type { Resting } from './views.ts'
import { WeightsStation } from './weightsStation.ts'

/** The two ribbons: rows, chips and how far each is turned, as in the prototype. */
const TOKENS = { rowLength: 3.9, chipHeight: 0.2, rowSpace: 0.07, turn: -0.18 }
const WRITING = { rowLength: 3.7, chipHeight: 0.21, rowSpace: 0.08, turn: 0.24 }

/** What the stations show: from the page's facts and words. */
type Shown = Pick<SceneOptions, 'facts' | 'tokens' | 'words'>

/** How visible a station is and how much of its work is done, both from 0 to 1. */
interface Progress {
  presence: MovingNumber
  work: MovingNumber
}

export class QueenStations {
  private readonly progress: Readonly<Record<StationId, Progress>> = {
    tokens: { presence: new MovingNumber(0), work: new MovingNumber(1) },
    weights: { presence: new MovingNumber(0), work: new MovingNumber(1) },
    writing: { presence: new MovingNumber(0), work: new MovingNumber(1) },
  }
  /** The hollow chip of the stop sequence. */
  private readonly stop = new MovingNumber(0)
  /** When the answer last started to be written, on the scene's clock. */
  private writesFrom = -Infinity
  private readonly answerLength: number
  private readonly tokens: TokenRibbon
  private readonly weights: WeightsStation
  private readonly writing: TokenRibbon

  constructor(scene: THREE.Scene, shown: Shown, look: Look) {
    const { turnMessage, answers } = shown.tokens
    const [firstAnswer] = answers
    this.answerLength = firstAnswer.length
    this.tokens = new TokenRibbon({ tokens: turnMessage, colour: 'blue', ...TOKENS }, look)
    this.weights = new WeightsStation(turnMessage, shown.words.weights, look)
    this.writing = new TokenRibbon(
      { tokens: firstAnswer, stopText: shown.facts.setup.stop, colour: 'orange', ...WRITING },
      look,
    )
    for (const { group } of [this.tokens, this.weights, this.writing]) {
      group.position.set(PLACES.model.x, 0, PLACES.model.z)
      group.visible = false
      scene.add(group)
    }
  }

  /** What a click can hit: each station opens its own card (design 7.2). */
  get parts(): (readonly [THREE.Object3D, StationId])[] {
    return [
      [this.tokens.group, 'tokens'],
      [this.weights.group, 'weights'],
      [this.writing.group, 'writing'],
    ]
  }

  private get moving(): MovingNumber[] {
    return [
      this.stop,
      ...Object.values(this.progress).flatMap(({ presence, work }) => [presence, work]),
    ]
  }

  /** When the last movement is over, on the scene's clock; `-Infinity` while none runs. */
  get ends(): number {
    return Math.max(...this.moving.map((number) => number.ends))
  }

  /** Draws every word and chip again: another theme, or the fonts have arrived (design 22). */
  redraw(look: Look): void {
    for (const station of [this.tokens, this.weights, this.writing]) station.redraw(look)
  }

  /**
   * Shows the stations of a view. On Next the station of the new step plays its work from the start;
   * in every other case a station comes with its work done (design 11.3).
   */
  show({ stations, stopped }: Resting, movement: Movement, clock: number): void {
    if (finishesFirst(movement)) this.finish()
    const plays = travels(movement) && movement !== 'request'
    for (const id of STATION_IDS) {
      if (!stations.includes(id)) this.hide(id, movement, clock)
      else if (plays) this.play(id, movement, clock)
      else this.showDone(id, movement, clock)
    }
    const stop = stopped ? 1 : 0
    if (this.stop.heading !== stop) this.stop.move(clock, { to: stop, ...TIMES[movement].stopChip })
  }

  /** Every movement under way is at its end at once. */
  finish(): void {
    for (const number of this.moving) number.finish()
    this.writesFrom = -Infinity
  }

  /** How many tokens of the answer are on the ribbon at `clock` (step 3.3). */
  writtenAt(clock: number): number {
    if (clock < this.writesFrom) return 0
    return Math.round(this.progress.writing.work.at(clock) * this.answerLength)
  }

  /** The height of the middle of a station's gap, in the world, while the Queen is `openness` open. */
  heightOf(station: StationId, openness: number): number {
    return gapMiddle(QUEEN, STATION_IDS.indexOf(station), openness)
  }

  /** Sets every station as it is at `clock`; each rides in the middle of its gap. */
  draw(clock: number, openness: number, options: { reducedMotion: boolean }): void {
    const { tokens, weights, writing } = this.progress
    this.tokens.group.position.y = this.heightOf('tokens', openness)
    this.weights.group.position.y = this.heightOf('weights', openness)
    this.writing.group.position.y = this.heightOf('writing', openness)
    this.tokens.draw({ work: tokens.work.at(clock), stop: 0, presence: tokens.presence.at(clock) })
    this.weights.draw({
      work: weights.work.at(clock),
      presence: weights.presence.at(clock),
      clock,
      repeats: !options.reducedMotion,
    })
    this.writing.draw({
      work: writing.work.at(clock),
      stop: this.stop.at(clock),
      presence: writing.presence.at(clock),
    })
  }

  dispose(): void {
    for (const station of [this.tokens, this.weights, this.writing]) station.dispose()
  }

  private hide(id: StationId, movement: Movement, clock: number): void {
    const { presence } = this.progress[id]
    if (presence.heading !== 0) presence.move(clock, { to: 0, ...TIMES[movement].stationOut })
  }

  /** The station's work from its start. One that "Look inside" left there fades out first. */
  private play(id: StationId, movement: Movement, clock: number): void {
    const { presence, work } = this.progress[id]
    const { stationIn, stationOut } = TIMES[movement]
    presence.move(clock, { to: 0, ...stationOut }, { to: 1, ...stationIn })
    const emptied = stationOut.delay + stationOut.duration
    work.move(clock, { to: 0, delay: emptied, duration: 0 }, { to: 1, ...STATION_WORK[id] })
    if (id === 'writing') this.writesFrom = clock + emptied
  }

  /** The station with its work done; work still under way hurries to its end. */
  private showDone(id: StationId, movement: Movement, clock: number): void {
    const { presence, work } = this.progress[id]
    const { stationIn, stationOut } = TIMES[movement]
    if (work.heading !== 1 || work.ends > clock) work.move(clock, { to: 1, ...stationOut })
    if (presence.heading !== 1) presence.move(clock, { to: 1, ...stationIn })
  }
}
