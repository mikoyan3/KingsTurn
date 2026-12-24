import { memo, useMemo, useState, type KeyboardEvent, type ReactElement } from 'react'
import { Link } from 'react-router'
import {
  CartesianGrid,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
  type ScatterShapeProps,
} from 'recharts'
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
/** Half the tooltip's width (`w-48`), which keeps it inside the graph. */
const TOOLTIP_HALF_WIDTH = '6rem'
/** The tooltip's distance above the middle of its dot. */
const TOOLTIP_GAP_PX = 10
/** The room above the first Agent's row and below the last, in rows. */
const HALF_ROW = 0.5

interface NamedDot {
  readonly dot: Dot
  readonly cx: number
  readonly cy: number
}
type OnName = (named: NamedDot | null) => void

/**
 * The Accuracy of every Game (#218): one dot per judged Game of each Agent, with a line at the
 * Agent's Accuracy over all its Moves. A dot is a link to its Game, and names it on hover and focus.
 */
export function AccuracyDots({
  accuracies,
  className,
}: Readonly<{ accuracies: readonly AgentAccuracies[]; className: string }>): ReactElement {
  // Kept, because `DotsPlot` draws again when the plot changes identity.
  const plot = useMemo(() => accuracyPlot(accuracies), [accuracies])
  const [hovered, setHovered] = useState<NamedDot | null>(null)
  const [focused, setFocused] = useState<NamedDot | null>(null)
  // Another judged Game gives new dots in other places: the old one is no longer where it was.
  const named = [hovered, focused].find(
    (candidate) => candidate && plot.dots.includes(candidate.dot),
  )

  return (
    <ChartFigure
      title="Accuracy of every game"
      finding={steadinessTitle(
        accuracies.map(({ name, games }) => ({
          name,
          accuracies: games.map(({ accuracy }) => accuracy),
        })),
      )}
      note="Each dot is a game; choose one to open it. The line is the accuracy over all moves."
      className={className}
      config={config}
      legend={[]}
      table={accuracyTable(accuracies)}
    >
      <div className="relative">
        <DotsPlot plot={plot} onHover={setHovered} onFocus={setFocused} />
        {named && (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-10 w-48 -translate-x-1/2 -translate-y-full rounded-lg border bg-popover/95 px-2.5 py-1.5 text-xs wrap-anywhere text-popover-foreground shadow-xl"
            style={{
              left: `clamp(${TOOLTIP_HALF_WIDTH}, ${String(named.cx)}px, 100% - ${TOOLTIP_HALF_WIDTH})`,
              top: `${String(named.cy - TOOLTIP_GAP_PX)}px`,
            }}
          >
            {named.dot.label}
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
  onHover,
  onFocus,
}: Readonly<{ plot: AccuracyPlot; onHover: OnName; onFocus: OnName }>): ReactElement {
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
          domain={[-HALF_ROW, names.length - HALF_ROW]}
          ticks={names.map((_, row) => row)}
          width={1}
          interval={0}
          axisLine={false}
          tickLine={false}
          tick={({ y, index }: { y: number | string; index: number }) => (
            <AgentTick y={y} rowHeight={rowHeight} name={names[index]} />
          )}
        />
        <Scatter
          data={averages}
          isAnimationActive={false}
          shape={({ cx, cy, index }: ScatterShapeProps) => renderAverage(cx, cy, averages[index])}
        />
        <Scatter
          data={dots}
          isAnimationActive={false}
          shape={({ cx, cy, index }: ScatterShapeProps) => {
            const dot = dots[index]
            return cx === undefined || cy === undefined || !dot ? (
              <g />
            ) : (
              <GameDot
                cx={cx}
                cy={cy + MARK_OFFSET_PX + dot.offset}
                dot={dot}
                onHover={onHover}
                onFocus={onFocus}
              />
            )
          }}
        />
      </ScatterChart>
    </ChartContainer>
  )
})

function renderAverage(
  cx: number | undefined,
  cy: number | undefined,
  average: Average | undefined,
): ReactElement {
  if (cx === undefined || cy === undefined || !average) return <g />
  const middle = cy + MARK_OFFSET_PX
  return (
    <line
      x1={cx}
      x2={cx}
      y1={middle - average.halfHeight}
      y2={middle + average.halfHeight}
      stroke="var(--foreground)"
      strokeWidth={2}
    />
  )
}

function GameDot({
  cx,
  cy,
  dot,
  onHover,
  onFocus,
}: Readonly<{
  cx: number
  cy: number
  dot: Dot
  onHover: OnName
  onFocus: OnName
}>): ReactElement {
  return (
    <Link
      to={`/games/${dot.gameId}`}
      aria-label={dot.label}
      tabIndex={dot.isFirst ? 0 : -1}
      data-dot
      className="group outline-none"
      onMouseEnter={() => {
        onHover({ dot, cx, cy })
      }}
      onMouseLeave={() => {
        onHover(null)
      }}
      onFocus={() => {
        onFocus({ dot, cx, cy })
      }}
      onBlur={() => {
        onFocus(null)
      }}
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
  const dots = [...(figure?.querySelectorAll('[data-dot]') ?? [])]
  const next = dots[dots.findIndex((dot) => dot === currentTarget) + step]
  if (next instanceof SVGElement) next.focus()
}
