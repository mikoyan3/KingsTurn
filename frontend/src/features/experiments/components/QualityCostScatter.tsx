import type { ReactElement } from 'react'
import { CartesianGrid, LabelList, Scatter, ScatterChart, XAxis, YAxis, ZAxis } from 'recharts'
import type { ExperimentResults } from '../api.ts'
import { formatDecimal } from '../resultsFormat.ts'
import { ChartFigure } from './ChartFigure.tsx'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/ui/chart.tsx'

const config = { agents: { label: 'Agent', color: 'var(--chart-1)' } } satisfies ChartConfig

const TITLE = 'Quality vs cost'
const HEIGHT_PX = 360
/** Marker area: about 10px across, above the dataviz skill's 8px minimum. */
const MARKER_AREA = 80
const COST_DIGITS = 3
/** Room on the log axis either side of the points, so no dot or label sits on the edge. */
const DOMAIN_PADDING = 2
const DEFAULT_DOMAIN = [0.00001, 0.01] as const
const LOG_STEPS = [1, 2, 5] as const

/**
 * The Tier argument (product design §5, view 7; research design §4): each Agent's Accuracy against
 * what one of its moves cost, cost on a log scale since Tiers differ by orders of magnitude. Each
 * dot is labelled with its Agent. An Agent without judged Moves or without a known, non-zero cost
 * cannot be placed; the note names it.
 */
export function QualityCostScatter({
  results,
}: Readonly<{ results: ExperimentResults }>): ReactElement {
  const placed = results.leaderboard.flatMap((row) => {
    const cost = row.cost_per_move_usd === null ? null : Number(row.cost_per_move_usd)
    return row.accuracy !== null && cost !== null && cost > 0
      ? [{ agent: row.agent.name, accuracy: row.accuracy, cost }]
      : []
  })
  const domain = costDomain(placed.map((point) => point.cost))
  const unplaced = results.leaderboard
    .filter((row) => !placed.some((point) => point.agent === row.agent.name))
    .map((row) => row.agent.name)
  const note =
    'Accuracy (0–100) against cost per move in USD, on a log scale.' +
    (unplaced.length
      ? ` Not shown, without judged Moves or a known cost: ${unplaced.join(', ')}.`
      : '')

  return (
    <ChartFigure
      title={TITLE}
      note={note}
      config={config}
      legend={[]}
      table={{
        rowLabel: 'Agent',
        columns: ['Accuracy', 'Cost / move'],
        rows: results.leaderboard.map((row) => ({
          header: row.agent.name,
          cells: [
            formatDecimal(row.accuracy, 1),
            row.cost_per_move_usd === null ? '—' : formatCost(Number(row.cost_per_move_usd)),
          ],
        })),
      }}
    >
      <ChartContainer
        config={config}
        className="aspect-auto w-full"
        style={{ height: `${String(HEIGHT_PX)}px` }}
      >
        <ScatterChart margin={{ top: 24, right: 24, bottom: 24, left: 8 }}>
          <CartesianGrid />
          <XAxis
            type="number"
            dataKey="cost"
            name="Cost / move"
            scale="log"
            domain={domain}
            ticks={logTicks(domain)}
            allowDataOverflow
            tickFormatter={(value: number) => formatCost(value)}
            label={{
              value: 'Cost per move (USD, log scale)',
              position: 'insideBottom',
              offset: -12,
            }}
          />
          <YAxis
            type="number"
            dataKey="accuracy"
            name="Accuracy"
            domain={['auto', 'auto']}
            label={{ value: 'Accuracy (0–100)', angle: -90, position: 'insideLeft' }}
          />
          <ZAxis range={[MARKER_AREA, MARKER_AREA]} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                hideLabel
                formatter={(value, name) =>
                  name === 'Cost / move'
                    ? `Cost / move: ${formatCost(Number(value))}`
                    : `${String(name)}: ${Number(value).toFixed(1)}`
                }
              />
            }
          />
          <Scatter
            name="Agent"
            data={placed}
            fill="var(--color-agents)"
            stroke="var(--background)"
            strokeWidth={2}
            isAnimationActive={false}
          >
            <LabelList dataKey="agent" position="top" offset={10} className="fill-foreground" />
          </Scatter>
        </ScatterChart>
      </ChartContainer>
    </ChartFigure>
  )
}

/** The cost axis: a factor of {@link DOMAIN_PADDING} beyond the cheapest and dearest Agent. */
function costDomain(costs: readonly number[]): [number, number] {
  if (costs.length === 0) return [DEFAULT_DOMAIN[0], DEFAULT_DOMAIN[1]]
  return [Math.min(...costs) / DOMAIN_PADDING, Math.max(...costs) * DOMAIN_PADDING]
}

/** 1, 2 and 5 times each power of ten inside `domain`: a log axis's readable ticks. */
function logTicks([low, high]: readonly [number, number]): number[] {
  const ticks: number[] = []
  for (
    let exponent = Math.floor(Math.log10(low));
    exponent <= Math.ceil(Math.log10(high));
    exponent++
  ) {
    for (const step of LOG_STEPS) {
      const tick = step * 10 ** exponent
      if (tick >= low && tick <= high) ticks.push(Number(tick.toPrecision(1)))
    }
  }
  return ticks
}

/** A cost too small for cents, to three significant digits: `0.000144` → `$0.000144`. */
function formatCost(usd: number): string {
  return `$${usd.toLocaleString('en-US', { maximumSignificantDigits: COST_DIGITS })}`
}
