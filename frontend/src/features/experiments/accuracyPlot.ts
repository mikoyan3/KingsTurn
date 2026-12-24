/** Where the dots of the Accuracy graph go (#218). */
import type { AgentAccuracies, GameAccuracy } from './accuracies.ts'
import { MARK_OFFSET_PX, rowHeight as rowHeightOf, rowsChartHeight } from './agentChart.ts'
import { formatDecimal } from '@/shared/lib/format.ts'

const BEST = 100
const TICK = 10
/** The scale starts at a multiple of ten at or below the lowest dot, and spans at least this much. */
const MIN_SPAN = 20
/** From this span on, only every second multiple of ten has a label. */
const WIDE_SPAN = 60
/** About how wide the graph is drawn, to tell which dots would cover each other. */
const PLOT_WIDTH_PX = 350
const RADIUS_PX = { few: 5, many: 3.5 }
/** With more Games of one Agent than this, its dots are drawn smaller. */
const MANY_GAMES = 40

export interface Dot extends GameAccuracy {
  /** The Agent's row, from 0 at the top. */
  readonly row: number
  readonly colour: string
  readonly radius: number
  /** How far it is moved up or down, so that dots side by side do not cover each other. */
  readonly offset: number
  /** The first dot is the graph's Tab stop; the arrow keys lead to the others. */
  readonly isFirst: boolean
}

/** An Agent's Accuracy over all its judged Moves. */
export interface Average {
  readonly row: number
  readonly accuracy: number
  readonly halfHeight: number
}

export interface AccuracyPlot {
  readonly names: readonly string[]
  readonly rowHeight: number
  readonly height: number
  readonly domain: readonly [number, number]
  readonly ticks: readonly number[]
  readonly dots: readonly Dot[]
  readonly averages: readonly Average[]
}

export function accuracyPlot(accuracies: readonly AgentAccuracies[]): AccuracyPlot {
  const allAccuracies = accuracies.flatMap(({ games }) => games.map(({ accuracy }) => accuracy))
  const from = Math.min(Math.floor(Math.min(...allAccuracies) / TICK) * TICK, BEST - MIN_SPAN)
  const step = BEST - from >= WIDE_SPAN ? 2 * TICK : TICK
  const rowHeight = rowHeightOf(accuracies.length)
  const halfHeight = rowHeight / 2 - MARK_OFFSET_PX
  const dots = accuracies.flatMap(({ games, colour }, row) => {
    const radius = games.length > MANY_GAMES ? RADIUS_PX.many : RADIUS_PX.few
    const sorted = [...games].sort((a, b) => a.accuracy - b.accuracy)
    const offsets = spread(
      sorted.map(({ accuracy }) => ((accuracy - from) / (BEST - from)) * PLOT_WIDTH_PX),
      2 * radius,
      halfHeight - radius,
    )
    return sorted.map((game, index) => ({
      ...game,
      row,
      colour,
      radius,
      offset: offsets[index] ?? 0,
    }))
  })
  const tickCount = Math.floor((BEST - from) / step) + 1
  return {
    names: accuracies.map(({ name, row }) => `${name}: ${formatDecimal(row.accuracy, 1)}`),
    rowHeight,
    height: rowsChartHeight(accuracies.length),
    domain: [from, BEST],
    ticks: Array.from({ length: tickCount }, (_, i) => BEST - (tickCount - 1 - i) * step),
    dots: dots.map((dot, index) => ({ ...dot, isFirst: index === 0 })),
    averages: accuracies.flatMap(({ row: { accuracy } }, row) =>
      accuracy === null ? [] : [{ row, accuracy, halfHeight }],
    ),
  }
}

/**
 * How far each dot at `xs` (ascending) is moved from the middle of its row: to the nearest lane
 * where the dot before it is at least `size` away, within `limit` of the middle. Where every lane is
 * taken, the dots overlap in the lane whose last dot is farthest away.
 */
function spread(xs: readonly number[], size: number, limit: number): number[] {
  const lanes = [{ offset: 0, last: -Infinity }]
  for (let offset = size; offset <= limit; offset += size) {
    lanes.push({ offset: -offset, last: -Infinity }, { offset, last: -Infinity })
  }
  return xs.map((x) => {
    const lane =
      lanes.find(({ last }) => x - last >= size) ??
      lanes.reduce((best, candidate) => (candidate.last < best.last ? candidate : best))
    lane.last = x
    return lane.offset
  })
}

/** One row per judged Game, one column per Agent, then each Agent's Accuracy over all its Moves. */
export function accuracyTable(accuracies: readonly AgentAccuracies[]): {
  rowLabel: string
  columns: readonly string[]
  rows: readonly { header: string; cells: readonly string[] }[]
} {
  const numbers = new Map(
    accuracies.flatMap(({ games }) => games.map(({ gameId, number }) => [gameId, number])),
  )
  return {
    rowLabel: 'Game',
    columns: accuracies.map(({ name }) => name),
    rows: [
      ...[...numbers]
        .sort(([, a], [, b]) => a - b)
        .map(([id, number]) => ({
          header: `Game ${String(number)}`,
          cells: accuracies.map(
            ({ games }) =>
              games
                .filter(({ gameId }) => gameId === id)
                .map(({ accuracy }) => formatDecimal(accuracy, 1))
                // An Agent that plays itself has two; one that did not play has none.
                .join(' / ') || formatDecimal(null, 1),
          ),
        })),
      {
        header: 'All judged moves',
        cells: accuracies.map(({ row }) => formatDecimal(row.accuracy, 1)),
      },
    ],
  }
}
