import { memo, useMemo, useState, type KeyboardEvent, type ReactElement } from 'react'
import { Link } from 'react-router'
import { CartesianGrid, Scatter, ScatterChart, XAxis, YAxis } from 'recharts'
import type { AgentAccuracies } from '../accuracies.ts'
import {
  accuracyPlot,
  accuracyTable,
  type AccuracyPlot,
  type Average,
  type Dot,
} from '../accuracyPlot.ts'
import { AXIS_TITLE, CHART_MARGIN, MARK_OFFSET_PX } from '../agentChart.ts'
import { steadinessTitle } from '../findings.ts'
import { AgentTick } from './AgentTick.tsx'
import { ChartFigure } from './ChartFigure.tsx'
import { ChartContainer, type ChartConfig } from '@/shared/ui/chart.tsx'

const config = {
  accuracy: { label: 'Accuracy', color: 'var(--foreground)' },
} satisfies ChartConfig

/** A dot answers to the pointer this far beyond its edge. */
const HIT_AREA_PX = 3

interface NamedDot {
  readonly label: string
  readonly cx: number
  readonly cy: number
}
type OnName = (dot: NamedDot | null) => void

/**
 * The Accuracy of every Game (#218): one dot per judged Game of each Agent, with a line at the
 * Agent's Accuracy over all its Moves. A dot is a link to its Game, and names it on hover and focus.
 */
export function AccuracyDots({
  accuracies,
  className,
}: Readonly<{ accuracies: readonly AgentAccuracies[]; className: string }>): ReactElement {
  const plot = useMemo(() => accuracyPlot(accuracies), [accuracies])
  const [named, setNamed] = useState<NamedDot | null>(null)

  return (
    <ChartFigure
      title="Accuracy of every Game"
      finding={steadinessTitle(
        accuracies.map(({ name, games }) => ({
          name,
          accuracies: games.map(({ accuracy }) => accuracy),
        })),
      )}
      note="Each dot is a Game; choose one to open it. The line is the Accuracy over all Moves."
      className={className}
      config={config}
      legend={[]}
      table={accuracyTable(accuracies)}
    >
      <div className="relative">
        <DotsPlot plot={plot} onName={setNamed} />
        {named && (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-10 w-48 -translate-x-1/2 -translate-y-full rounded-lg border bg-popover/95 px-2.5 py-1.5 text-xs wrap-anywhere text-popover-foreground shadow-xl"
            style={{
              left: `clamp(6rem, ${String(named.cx)}px, 100% - 6rem)`,
              top: `${String(named.cy - 10)}px`,
            }}
          >
            {named.label}
          </div>
        )}
      </div>
    </ChartFigure>
  )
}

/**
 * Apart from the tooltip, so that naming a dot does not draw the graph again: Recharts rebuilds its
 * points when a prop changes identity, and a rebuilt point loses the focus.
 */
const DotsPlot = memo(function DotsPlot({
  plot: { names, rowHeight, height, domain, ticks, dots, averages },
  onName,
}: Readonly<{ plot: AccuracyPlot; onName: OnName }>): ReactElement {
  return (
    <ChartContainer
      config={config}
      className="aspect-auto w-full"
      style={{ height: `${String(height)}px` }}
    >
      {/* The dots are links of their own; Recharts' keyboard layer would add a second Tab stop. */}
      <ScatterChart accessibilityLayer={false} margin={CHART_MARGIN}>
        <CartesianGrid horizontal={false} />
        <XAxis
          type="number"
          dataKey="accuracy"
          domain={domain}
          ticks={ticks}
          tickLine={false}
          label={{ ...AXIS_TITLE, value: 'Accuracy (0 to 100)' }}
        />
        <YAxis
          type="number"
          dataKey="row"
          reversed
          domain={[-0.5, names.length - 0.5]}
          ticks={names.map((_, row) => row)}
          width={1}
          interval={0}
          axisLine={false}
          tickLine={false}
          tick={({ y, index }: { y: number | string; index: number }) => (
            <AgentTick y={y} rowHeight={rowHeight} name={names[index]} />
          )}
        />
        <Scatter data={averages} isAnimationActive={false} shape={renderAverage} />
        <Scatter
          data={dots}
          isAnimationActive={false}
          shape={({ cx, cy, payload }: PointProps<Dot>) =>
            cx === undefined || cy === undefined || !payload ? (
              <g />
            ) : (
              <GameDot
                cx={cx}
                cy={cy + MARK_OFFSET_PX + payload.offset}
                dot={payload}
                onName={onName}
              />
            )
          }
        />
      </ScatterChart>
    </ChartContainer>
  )
})

/** What Recharts gives the shape of a point. */
interface PointProps<Point> {
  cx?: number | undefined
  cy?: number | undefined
  payload?: Point
}

function renderAverage({ cx, cy, payload }: PointProps<Average>): ReactElement {
  if (cx === undefined || cy === undefined || !payload) return <g />
  const middle = cy + MARK_OFFSET_PX
  return (
    <line
      x1={cx}
      x2={cx}
      y1={middle - payload.halfHeight}
      y2={middle + payload.halfHeight}
      stroke="var(--foreground)"
      strokeWidth={2}
    />
  )
}

function GameDot({
  cx,
  cy,
  dot,
  onName,
}: Readonly<{ cx: number; cy: number; dot: Dot; onName: OnName }>): ReactElement {
  const name = () => {
    onName({ label: dot.label, cx, cy })
  }
  const unname = () => {
    onName(null)
  }
  return (
    <Link
      to={`/games/${dot.gameId}`}
      aria-label={dot.label}
      tabIndex={dot.isFirst ? 0 : -1}
      data-dot
      className="group outline-none"
      onMouseEnter={name}
      onMouseLeave={unname}
      onFocus={name}
      onBlur={unname}
      onKeyDown={moveFocus}
    >
      <circle cx={cx} cy={cy} r={dot.radius + HIT_AREA_PX} fill="none" pointerEvents="all" />
      <circle
        cx={cx}
        cy={cy}
        r={dot.radius}
        fill={dot.colour}
        stroke="var(--foreground)"
        strokeWidth={1}
        className="group-hover:stroke-2 group-focus-visible:stroke-ring group-focus-visible:stroke-[3px]"
      />
    </Link>
  )
}

const STEPS: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
}

/** The arrow keys lead to the next and the previous dot: by Agent, then by Accuracy. */
function moveFocus(event: KeyboardEvent): void {
  const { currentTarget } = event
  const step = STEPS[event.key]
  if (step === undefined) return
  event.preventDefault()
  const figure = currentTarget.closest('figure')
  const dots = [...(figure?.querySelectorAll<SVGElement>('[data-dot]') ?? [])]
  dots[dots.findIndex((dot) => dot === currentTarget) + step]?.focus()
}
