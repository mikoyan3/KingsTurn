import type { ReactElement } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import type { ExperimentResults } from '../api.ts'
import type { MoveClass } from '@/shared/api/contract.ts'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/ui/chart.tsx'

/** Best play first, so the stack reads from good to bad, left to right. */
const ORDER: readonly MoveClass[] = ['great', 'best', 'good', 'inaccuracy', 'mistake', 'blunder']

const config = Object.fromEntries(
  ORDER.map((moveClass) => [
    moveClass,
    { label: legendName(moveClass), color: `var(--move-${moveClass})` },
  ]),
) satisfies ChartConfig

const PERCENT = 100
/** The chart grows with the number of Agents: one bar row each, plus the axis below. */
const BAR_ROW_HEIGHT_PX = 40
const AXIS_HEIGHT_PX = 48

/**
 * The move-class distribution per Agent (product design §5, view 3): one 100% stacked bar per
 * Agent over its judged Moves, coloured on a diverging scale from Great to Blunder. The legend
 * names every class with its symbol, so colour is never the only signal; the counts are in the
 * tooltip.
 */
export function MoveClassChart({
  results,
}: Readonly<{ results: ExperimentResults }>): ReactElement {
  const data = results.leaderboard.map((row) => {
    const count = (moveClass: MoveClass): number => row.move_classes[moveClass] ?? 0
    const judged = ORDER.reduce((sum, moveClass) => sum + count(moveClass), 0)
    return {
      agent: row.agent.name,
      ...Object.fromEntries(
        ORDER.map((moveClass) => [moveClass, judged ? (PERCENT * count(moveClass)) / judged : 0]),
      ),
    }
  })

  return (
    <figure aria-labelledby="move-classes-title" className="flex flex-col gap-2">
      <figcaption id="move-classes-title" className="text-sm font-medium">
        Move classes per Agent
      </figcaption>
      <ChartContainer
        config={config}
        className="aspect-auto w-full"
        style={{ height: `${String(AXIS_HEIGHT_PX + BAR_ROW_HEIGHT_PX * data.length)}px` }}
      >
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 16, left: 8 }}>
          <CartesianGrid horizontal={false} />
          <XAxis
            type="number"
            domain={[0, PERCENT]}
            ticks={[0, 25, 50, 75, 100]}
            tickLine={false}
            label={{ value: 'Share of judged Moves (%)', position: 'insideBottom', offset: -8 }}
          />
          <YAxis type="category" dataKey="agent" tickLine={false} width={180} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, name) => `${String(name)}: ${Number(value).toFixed(1)}%`}
              />
            }
          />
          {ORDER.map((moveClass) => (
            <Bar
              key={moveClass}
              dataKey={moveClass}
              name={legendName(moveClass)}
              stackId="classes"
              fill={`var(--color-${moveClass})`}
              stroke="var(--background)"
              strokeWidth={2}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ChartContainer>
      <ul aria-label="Legend" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {ORDER.map((moveClass) => (
          <li key={moveClass} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-3 rounded-sm"
              style={{ backgroundColor: `var(--move-${moveClass})` }}
            />
            {legendName(moveClass)}
          </li>
        ))}
      </ul>
    </figure>
  )
}

/** `Great move !!`, `Good move`: the class's name with its fixed symbol, if it has one. */
function legendName(moveClass: MoveClass): string {
  const { name, symbol } = MOVE_CLASSES[moveClass]
  return symbol ? `${name} ${symbol}` : name
}
