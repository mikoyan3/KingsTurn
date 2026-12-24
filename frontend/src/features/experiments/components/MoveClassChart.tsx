import type { ReactElement } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Rectangle,
  XAxis,
  YAxis,
  type BarShapeProps,
  type LabelProps,
} from 'recharts'
import {
  AXIS_TITLE,
  CHART_MARGIN,
  MARK_OFFSET_PX,
  rowHeight as rowHeightOf,
  rowsChartHeight,
} from '../agentChart.ts'
import type { AgentRow } from '../agentRows.ts'
import { CLASS_ORDER, classLabel, classMark, moveShares } from '../moveShares.ts'
import { AgentTick } from './AgentTick.tsx'
import { ChartFigure } from './ChartFigure.tsx'
import type { MoveClass } from '@/shared/api/contract.ts'
import { formatNumber } from '@/shared/lib/format.ts'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/ui/chart.tsx'

const config = Object.fromEntries(
  CLASS_ORDER.map((moveClass) => [
    moveClass,
    { label: classLabel(moveClass), color: MOVE_CLASSES[moveClass].colour },
  ]),
) satisfies ChartConfig

const PERCENT = 100
/** The bar is as high as its row, less the name above it. */
const NAME_PX = 20
const MAX_BAR_PX = 64
/** A part of a bar needs this width for its mark: a symbol, or the word "Good". */
const MARK_WIDTH_PX = { symbol: 16, word: 34 }

/**
 * The move-class distribution per Agent (product design §5, view 3, and §11.10): one 100% stacked
 * bar per Agent over its judged Moves, on a diverging scale from Great to Blunder. Each part wears
 * its class's symbol where it fits, in the order of the legend, so colour is never the only signal.
 */
export function MoveClassChart({
  finding,
  rows,
  className,
}: Readonly<{ finding: string; rows: readonly AgentRow[]; className: string }>): ReactElement {
  const rowHeight = rowHeightOf(rows.length)
  const shareBars = rows.map(({ row, name }) => ({ id: row.agent.id, name, ...moveShares(row) }))

  return (
    <ChartFigure
      title="Move classes per agent"
      finding={finding}
      className={className}
      config={config}
      legend={CLASS_ORDER.map((moveClass) => ({
        label: classLabel(moveClass),
        color: MOVE_CLASSES[moveClass].colour,
      }))}
      table={{
        rowLabel: 'Agent',
        columns: CLASS_ORDER.map(classLabel),
        rows: rows.map(({ row, name }) => ({
          header: name,
          cells: CLASS_ORDER.map((moveClass) => formatNumber(row.move_classes[moveClass] ?? 0)),
        })),
      }}
    >
      <ChartContainer
        config={config}
        className="aspect-auto w-full"
        style={{ height: `${String(rowsChartHeight(rows.length))}px` }}
      >
        <BarChart data={shareBars} layout="vertical" margin={CHART_MARGIN}>
          <CartesianGrid horizontal={false} />
          <XAxis
            type="number"
            domain={[0, PERCENT]}
            ticks={[0, 25, 50, 75, 100]}
            tickLine={false}
            label={{ ...AXIS_TITLE, value: 'Share of judged moves (%)' }}
          />
          <YAxis
            type="category"
            dataKey="id"
            width={1}
            interval={0}
            axisLine={false}
            tickLine={false}
            tick={({ y, index }: { y: number | string; index: number }) => (
              <AgentTick y={y} rowHeight={rowHeight} name={rows[index]?.name} />
            )}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(id) => shareBars.find((bar) => bar.id === id)?.name}
                formatter={(value, name) => `${String(name)}: ${Number(value).toFixed(1)}%`}
              />
            }
          />
          {CLASS_ORDER.map((moveClass) => (
            <Bar
              key={moveClass}
              dataKey={moveClass}
              name={classLabel(moveClass)}
              stackId="classes"
              barSize={Math.min(MAX_BAR_PX, rowHeight - NAME_PX)}
              fill={MOVE_CLASSES[moveClass].colour}
              stroke="var(--background)"
              strokeWidth={2}
              isAnimationActive={false}
              shape={(bar: BarShapeProps) => <Rectangle {...bar} y={bar.y + MARK_OFFSET_PX} />}
            >
              <LabelList
                dataKey={moveClass}
                content={(label: LabelProps) => <PartMark label={label} moveClass={moveClass} />}
              />
            </Bar>
          ))}
        </BarChart>
      </ChartContainer>
    </ChartFigure>
  )
}

/** The symbol of `moveClass` on its part of a bar, where there is room for it. */
function PartMark({
  label: { x, y, width, height },
  moveClass,
}: Readonly<{ label: LabelProps; moveClass: MoveClass }>): ReactElement {
  const room = MOVE_CLASSES[moveClass].symbol ? MARK_WIDTH_PX.symbol : MARK_WIDTH_PX.word
  if (!(Number(width) >= room)) return <g />
  return (
    <text
      x={Number(x) + Number(width) / 2}
      y={Number(y) + Number(height) / 2 + MARK_OFFSET_PX}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={12}
      fontWeight={700}
      fill={MOVE_CLASSES[moveClass].onColour}
      pointerEvents="none"
    >
      {classMark(moveClass)}
    </text>
  )
}
