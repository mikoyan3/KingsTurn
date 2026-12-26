import type { ReactElement } from 'react'
import { Bar, BarChart, CartesianGrid, Rectangle, XAxis, YAxis, type BarShapeProps } from 'recharts'
import { DRAW_COLOUR, type Pairing } from '../pairings.ts'
import { ChartFigure } from './ChartFigure.tsx'
import { formatNumber } from '@/shared/lib/format.ts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/ui/chart.tsx'

const BAR_ROW_HEIGHT_PX = 48
const AXIS_HEIGHT_PX = 48
/** Room for the names of a pairing; more when setups make them long, so that rows never overlap. */
const LABEL_WIDTH_PX = { short: 220, long: 300 }
const LONG_LABEL_CHARS = 50

const config = { draws: { label: 'Draw', color: DRAW_COLOUR } } satisfies ChartConfig

/** One pairing's row of the graph. */
interface PairingRow {
  readonly pairing: string
  readonly firstWins: number
  readonly draws: number
  readonly secondWins: number
}

/**
 * Head to head (#215): one bar per pairing, split into the first Agent's wins, the draws and the
 * second Agent's wins. Each Agent has its own colour, so the legend names the Agents; the order
 * of the names in a row's label says whose end of the bar is whose.
 */
export function HeadToHeadChart({
  pairings,
}: Readonly<{ pairings: readonly Pairing[] }>): ReactElement {
  const rows = pairings.map(({ first, second, record }) => ({
    pairing: `${first.name} – ${second.name}`,
    firstWins: record.wins,
    draws: record.draws,
    secondWins: record.losses,
  }))
  const agents = new Map(
    pairings.flatMap(({ first, second }) => [first, second]).map((agent) => [agent.id, agent]),
  )

  return (
    <ChartFigure
      title="Head to head"
      note="Games between each two agents: the wins of the first on the left, draws, the wins of the second on the right."
      config={config}
      legend={[
        ...[...agents.values()].map(({ name, colour }) => ({
          label: `${name} won`,
          color: colour,
        })),
        { label: 'Draw', color: DRAW_COLOUR },
      ]}
      table={{
        rowLabel: 'Pairing',
        columns: ['Wins of the first', 'Draws', 'Wins of the second'],
        rows: rows.map((row) => ({
          header: row.pairing,
          cells: [row.firstWins, row.draws, row.secondWins].map(formatNumber),
        })),
      }}
    >
      <PairingBars rows={rows} pairings={pairings} />
    </ChartFigure>
  )
}

/** The graph itself: a row per pairing, `rows` and `pairings` in the same order. */
function PairingBars({
  rows,
  pairings,
}: Readonly<{
  rows: readonly PairingRow[]
  pairings: readonly Pairing[]
}>): ReactElement {
  const hasLongLabel = rows.some(({ pairing }) => pairing.length > LONG_LABEL_CHARS)
  return (
    <ChartContainer
      config={config}
      className="aspect-auto w-full"
      style={{ height: `${String(AXIS_HEIGHT_PX + BAR_ROW_HEIGHT_PX * rows.length)}px` }}
    >
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 12, bottom: 16, left: 8 }}>
        <CartesianGrid horizontal={false} />
        <XAxis
          type="number"
          domain={[0, 'dataMax']}
          allowDecimals={false}
          tickFormatter={formatNumber}
          tickLine={false}
          label={{ value: 'Games', position: 'insideBottom', offset: -8 }}
        />
        <YAxis
          type="category"
          dataKey="pairing"
          tickLine={false}
          width={hasLongLabel ? LABEL_WIDTH_PX.long : LABEL_WIDTH_PX.short}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(value, name) => `${String(name)}: ${formatNumber(Number(value))}`}
            />
          }
        />
        <Bar
          dataKey="firstWins"
          name="Wins of the first"
          stackId="games"
          stroke="var(--background)"
          strokeWidth={2}
          isAnimationActive={false}
          shape={(bar: BarShapeProps) => (
            <Rectangle {...bar} fill={pairings[bar.index]?.first.colour} />
          )}
        />
        <Bar
          dataKey="draws"
          name="Draws"
          stackId="games"
          fill={DRAW_COLOUR}
          stroke="var(--background)"
          strokeWidth={2}
          isAnimationActive={false}
        />
        <Bar
          dataKey="secondWins"
          name="Wins of the second"
          stackId="games"
          stroke="var(--background)"
          strokeWidth={2}
          isAnimationActive={false}
          shape={(bar: BarShapeProps) => (
            <Rectangle {...bar} fill={pairings[bar.index]?.second.colour} />
          )}
        />
      </BarChart>
    </ChartContainer>
  )
}
