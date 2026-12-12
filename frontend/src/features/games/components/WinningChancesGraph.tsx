import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
  type ReactElement,
} from 'react'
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
  /** Winning chances after the move, from White's view (−1 to +1). */
  white: number
}

/** With more Moves than this the dots would run together, so they are drawn smaller. */
const MANY_MOVES = 40

// Recharts rebuilds every point when its data or a prop like these changes identity, and a rebuilt
// point loses the focus. So they are constants, and what a selection changes reaches the points
// through a context.
const MARGIN = { top: 8, right: 12, bottom: 8, left: 0 }
const X_PADDING = { left: 8, right: 8 }
/** Above +1 is room for the name of the turning point, so that it never covers the curve. */
const Y_DOMAIN = [-1, 1.6]
const Y_TICKS = [-1, 0, 1]
const yTick = (value: number): string => (value > 0 ? '+1' : value < 0 ? '−1' : '0')

interface PointContext {
  readonly radius: number
  readonly selectedPly: number | undefined
  /** The one point that is a Tab stop: the selected one, else the first. */
  readonly tabbablePly: number | undefined
  readonly nameOf: (point: Point) => string
  readonly onSelect: (ply: number) => void
}
const Points = createContext<PointContext | null>(null)

/**
 * The story of the Game (#213): its Winning chances after each judged move, from White's view (one
 * series, so no legend: the title names it and its side). The turning point has a dashed
 * line with its name. Each point is a button: clicking it, or Enter / Space on it, selects that
 * move, and its label carries the value, so the graph does not depend on sight. Only the selected
 * point is a Tab stop; ← / → already step through the moves and take the focus along. It is as high
 * as the strip of Turns, whose place it takes, so the axes have no titles of their own.
 */
export function WinningChancesGraph({
  evaluationSet,
  labels,
  turningPly,
  selectedPly,
  onSelect,
}: Readonly<{
  evaluationSet: EvaluationSet
  /** The move list's label of each ply (`1… e5`). */
  labels: ReadonlyMap<number, string>
  /** The ply of the turning point, if the Game had one. */
  turningPly: number | undefined
  selectedPly: number | undefined
  onSelect: (ply: number) => void
}>): ReactElement {
  const data = useMemo<Point[]>(
    () =>
      evaluationSet.moves.map(({ ply, color, winning_chances_after: chances }) => ({
        ply,
        white: color === 'white' ? chances : -chances,
      })),
    [evaluationSet],
  )
  const labelOf = (ply: number) => labels.get(ply) ?? `Ply ${ply}`
  const turningIndex = data.findIndex((point) => point.ply === turningPly)

  const points: PointContext = {
    radius: data.length > MANY_MOVES ? 2.5 : 4,
    selectedPly,
    tabbablePly: data.some(({ ply }) => ply === selectedPly) ? selectedPly : data[0]?.ply,
    nameOf: ({ ply, white }) =>
      `${labelOf(ply)}: White ${signed(white)}${ply === turningPly ? ', turning point' : ''}`,
    onSelect,
  }

  return (
    <Points value={points}>
      <figure aria-labelledby="game-story-title" className="flex flex-col">
        <figcaption id="game-story-title" className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">The story of the Game</span>
          {': Winning chances for White after each Move'}
        </figcaption>
        <ChartContainer config={config} className="aspect-auto h-20 w-full">
          {/* Recharts' own keyboard layer would add a second Tab stop and answer ← / → too. */}
          <LineChart data={data} accessibilityLayer={false} margin={MARGIN}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="ply" hide padding={X_PADDING} />
            <YAxis
              domain={Y_DOMAIN}
              ticks={Y_TICKS}
              interval={0}
              tickFormatter={yTick}
              tickLine={false}
              axisLine={false}
              width={24}
            />
            <ReferenceLine y={0} stroke="var(--border)" />
            {turningPly !== undefined && turningIndex >= 0 && (
              <ReferenceLine
                x={turningPly}
                stroke="var(--foreground)"
                strokeDasharray="3 3"
                label={{
                  value: 'Turning point',
                  // On the side with more room, so the name is never cut off at the edge.
                  position: turningIndex < data.length / 2 ? 'insideTopLeft' : 'insideTopRight',
                  fill: 'var(--foreground)',
                  offset: 3,
                }}
              />
            )}
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) => {
                    // The hovered point is one of `data`: found by identity, it needs no cast.
                    const hovered: unknown = payload[0]?.payload
                    const point = data.find((candidate) => candidate === hovered)
                    return point && labelOf(point.ply)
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
              dot={renderPoint}
            />
          </LineChart>
        </ChartContainer>
      </figure>
    </Points>
  )
}

function renderPoint({
  cx,
  cy,
  index,
  payload,
}: {
  cx?: number
  cy?: number
  index?: number
  payload?: Point
}): ReactElement {
  if (cx === undefined || cy === undefined || !payload) return <g key={`none-${String(index)}`} />
  return <PointButton key={payload.ply} cx={cx} cy={cy} point={payload} />
}

/** One point of the graph; when it becomes the selected one it takes the focus from another point. */
function PointButton({ cx, cy, point }: Readonly<{ cx: number; cy: number; point: Point }>) {
  const points = useContext(Points)
  const circle = useRef<SVGCircleElement>(null)
  const selected = points?.selectedPly === point.ply
  useEffect(() => {
    if (selected && circle.current?.closest('figure')?.contains(document.activeElement)) {
      circle.current.focus({ preventScroll: true })
    }
  }, [selected])
  if (!points) return null
  return (
    <circle
      ref={circle}
      role="button"
      tabIndex={points.tabbablePly === point.ply ? 0 : -1}
      aria-label={points.nameOf(point)}
      aria-current={selected ? 'true' : undefined}
      cx={cx}
      cy={cy}
      r={selected ? 6 : points.radius}
      fill={selected ? 'var(--color-white)' : 'var(--background)'}
      stroke="var(--color-white)"
      strokeWidth={2}
      className="cursor-pointer outline-none focus-visible:stroke-ring focus-visible:stroke-[3px]"
      onClick={() => {
        points.onSelect(point.ply)
      }}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        points.onSelect(point.ply)
      }}
    />
  )
}

/** `+0.30`, `−0.30` (a true minus sign), `0.00`. */
function signed(value: number): string {
  const text = Math.abs(value).toFixed(2)
  if (text === '0.00') return text
  return value > 0 ? `+${text}` : `−${text}`
}
