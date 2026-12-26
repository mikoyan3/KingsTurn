// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The Queen's three stations (design 6.4, 12.2): the turn message cut into tokens, the weights, and
// the answer written token by token. This module says which of them show and how far each has got;
// the ribbons and the weights station draw themselves.
import type * as THREE from 'three'
import { QUEEN_STATION_IDS, type QueenStationId, type SceneOptions } from '../sceneContract.ts'
import type { Look } from './colours.ts'
import { PLACES } from './framings.ts'
import { MovingNumber } from './motion.ts'
import { finishesFirst, STATION_WORK, TIMES, type Movement } from './movement.ts'
import { StationProgress } from './stationProgress.ts'
import { stationHeight } from './stations.ts'
import { TokenRibbon } from './tokenRibbon.ts'
import type { Resting } from './views.ts'
import { WeightsStation } from './weightsStation.ts'

/** The two ribbons: rows, chips and how far each is turned, as in the prototype. */
const TOKENS = { rowLength: 3.9, chipHeight: 0.2, rowSpace: 0.07, turn: -0.18 }
const WRITING = { rowLength: 3.7, chipHeight: 0.21, rowSpace: 0.08, turn: 0.24 }

/** What the stations show: from the page's facts and words. */
type Shown = Pick<SceneOptions, 'facts' | 'tokens' | 'words'>

export class QueenStations {
  private readonly progress: Readonly<Record<QueenStationId, StationProgress>> = {
    tokens: new StationProgress(),
    weights: new StationProgress(),
    writing: new StationProgress(),
  }
  /** The hollow chip of the stop sequence. */
  private readonly stop = new MovingNumber(0)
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
  get parts(): (readonly [THREE.Object3D, QueenStationId])[] {
    return [
      [this.tokens.group, 'tokens'],
      [this.weights.group, 'weights'],
      [this.writing.group, 'writing'],
    ]
  }

  /** When the last movement is over, on the scene's clock; `-Infinity` while none runs. */
  get ends(): number {
    return Math.max(this.stop.ends, ...Object.values(this.progress).map(({ ends }) => ends))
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
    for (const id of QUEEN_STATION_IDS)
      this.progress[id].show(stations.includes(id), movement, clock, STATION_WORK[id])
    if (finishesFirst(movement)) this.stop.finish()
    const stop = stopped ? 1 : 0
    if (this.stop.heading !== stop) this.stop.move(clock, { to: stop, ...TIMES[movement].stopChip })
  }

  /** Every movement under way is at its end at once. */
  finish(): void {
    this.stop.finish()
    for (const progress of Object.values(this.progress)) progress.finish()
  }

  /** How many tokens of the answer are on the ribbon at `clock` (step 3.3). */
  writtenAt(clock: number): number {
    const { writing } = this.progress
    return writing.isEmptyAt(clock) ? 0 : Math.round(writing.workAt(clock) * this.answerLength)
  }

  /** Sets every station as it is at `clock`; each rides in the middle of its gap. */
  draw(clock: number, openness: number, options: { reducedMotion: boolean }): void {
    const { tokens, weights, writing } = this.progress
    this.tokens.group.position.y = stationHeight('model', 'tokens', openness)
    this.weights.group.position.y = stationHeight('model', 'weights', openness)
    this.writing.group.position.y = stationHeight('model', 'writing', openness)
    this.tokens.draw({ work: tokens.workAt(clock), stop: 0, presence: tokens.presenceAt(clock) })
    this.weights.draw({
      work: weights.workAt(clock),
      presence: weights.presenceAt(clock),
      clock,
      repeats: !options.reducedMotion,
    })
    this.writing.draw({
      work: writing.workAt(clock),
      stop: this.stop.at(clock),
      presence: writing.presenceAt(clock),
    })
  }

  dispose(): void {
    for (const station of [this.tokens, this.weights, this.writing]) station.dispose()
  }
}
