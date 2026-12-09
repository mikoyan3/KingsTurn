import type { KeyboardEvent, ReactElement } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts'
import type { EvaluationSet } from '../api/evaluations.ts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/ui/chart.tsx'

const config = {
  white: { label: 'White', color: 'var(--chart-1)' },
} satisfies ChartConfig

interface Point {
  ply: number
  label: string
  /** Winning chances after the move, from White's view (−1 to +1). */
  white: number
}

/**
 * The Game's Winning chances after each judged move, from White's view (one series, so no legend:
 * the title names it). Each point is a button: clicking it, or Enter / Space on it, selects that
 * move, and its label carries the value, so the graph does not depend on sight. Only the selected
 * point is a Tab stop.
 */
export function WinningChancesGraph({
  evaluationSet,
  labels,
  selectedPly,
  onSelect,
}: Readonly<{
  evaluationSet: EvaluationSet
  /** The move list's label of each ply (`1… e5`). */
  labels: ReadonlyMap<number, string>
  selectedPly: number | undefined
  onSelect: (ply: number) => void
}>): ReactElement {
  const data: Point[] = evaluationSet.moves.map((judged) => ({
    ply: judged.ply,
    label: labels.get(judged.ply) ?? `Ply ${judged.ply}`,
    white: judged.color === 'white' ? judged.winning_chances_after : -judged.winning_chances_after,
  }))
  const hasSelected = data.some((point) => point.ply === selectedPly)

  return (
    <figure aria-labelledby="winning-chances-title" className="flex flex-col gap-2">
      <figcaption id="winning-chances-title" className="text-sm font-medium">
        Winning chances for White
      </figcaption>
      <ChartContainer config={config} className="aspect-auto h-48 w-full">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 16, left: 16 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="ply"
            tickLine={false}
            label={{ value: 'Ply', position: 'insideBottom', offset: -8 }}
          />
          <YAxis
            domain={[-1, 1]}
            ticks={[-1, -0.5, 0, 0.5, 1]}
            tickLine={false}
            width={36}
            label={{
              value: 'Winning chances',
              angle: -90,
              position: 'left',
              offset: 4,
              style: { textAnchor: 'middle' },
            }}
          />
          <ReferenceLine y={0} stroke="var(--border)" />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => {
                  // The hovered point is one of `data`: found by identity, its label needs no cast.
                  const hovered: unknown = payload[0]?.payload
                  return data.find((point) => point === hovered)?.label
                }}
                formatter={(value) => signed(Number(value))}
              />
            }
          />
          <Line
            dataKey="white"
            type="linear"
            stroke="var(--color-white)"
            strokeWidth={2}
            isAnimationActive={false}
            dot={(props: { cx?: number; cy?: number; index?: number; payload?: Point }) => {
              const { cx, cy, index, payload } = props
              if (cx === undefined || cy === undefined || !payload)
                return <g key={`none-${String(index)}`} />
              const selected = payload.ply === selectedPly
              // One Tab stop for the whole graph (the selected point, else the first); ← / →
              // already step through the moves from anywhere on the screen.
              const tabbable = selected || (!hasSelected && payload.ply === data[0]?.ply)
              const select = () => onSelect(payload.ply)
              return (
                <circle
                  key={payload.ply}
                  role="button"
                  tabIndex={tabbable ? 0 : -1}
                  aria-label={`${payload.label}: White ${signed(payload.white)}`}
                  aria-current={selected ? 'true' : undefined}
                  cx={cx}
                  cy={cy}
                  r={selected ? 6 : 4}
                  fill={selected ? 'var(--color-white)' : 'var(--background)'}
                  stroke="var(--color-white)"
                  strokeWidth={2}
                  className="cursor-pointer outline-none focus-visible:stroke-ring focus-visible:stroke-[3px]"
                  onClick={select}
                  onKeyDown={(event: KeyboardEvent) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return
                    event.preventDefault()
                    select()
                  }}
                />
              )
            }}
          />
        </LineChart>
      </ChartContainer>
    </figure>
  )
}

/** `+0.30`, `−0.30` (a true minus sign), `0.00`. */
function signed(value: number): string {
  const text = Math.abs(value).toFixed(2)
  if (text === '0.00') return text
  return value > 0 ? `+${text}` : `−${text}`
}
