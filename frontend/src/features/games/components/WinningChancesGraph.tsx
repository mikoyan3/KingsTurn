import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
  type ReactElement,
} from 'react'
import { Area, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from 'recharts'
import type { EvaluationSet } from '../api/evaluations.ts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/ui/chart.tsx'
import { useMotionClass } from '@/shared/lib/useMotionClass.ts'
import { cn } from '@/shared/lib/utils.ts'

const config = {
  white: { label: 'White', color: 'var(--foreground)' },
} satisfies ChartConfig

interface Point {
  ply: number
  /** Winning chances after the move, from White's view (−1 to +1). */
  white: number
  /** The part above the baseline, where White is ahead, and the part below, where Black is. */
  whiteAhead: number
  blackAhead: number
}

/** With more Moves than this the dots would run together, so they are drawn smaller. */
const MANY_MOVES = 40

// Recharts rebuilds every point when its data or a prop like these changes identity, and a rebuilt
// point loses the focus. So they are constants, and what a selection changes reaches the points
// through a context.
const MARGIN = { top: 8, right: 12, bottom: 8, left: 12 }
const X_PADDING = { left: 8, right: 8 }
const Y_DOMAIN: readonly number[] = [-1, 1]

interface PointContext {
  readonly radius: number
  readonly selectedPly: number | undefined
  /** The one point that is a Tab stop: the selected one, else the first. */
  readonly tabbablePly: number | undefined
  readonly turningPly: number | undefined
  readonly turningColour: string | undefined
  readonly nameOf: (point: DotPoint) => string
  readonly onSelect: (ply: number) => void
}
const Points = createContext<PointContext | null>(null)

/** What a dot needs of its point. */
type DotPoint = Pick<Point, 'ply' | 'white'>

/**
 * The story of the Game (#213) in Final mix's look (#254): its Winning chances after each judged
 * move from White's view, as a line over a baseline, the area above it in White's colour and below
 * it in Black's, with who is ahead written at the top and the bottom. The turning point is a white
 * dot ringed in the colour of the side that lost it. Each point is a button: clicking it, or Enter /
 * Space on it, selects that move, and its label carries the value, so the graph does not depend on
 * sight. Only the selected point is a Tab stop; ← / → already step through the moves and take the
 * focus along. It is as high as the strip of Turns, whose place it takes.
 */
export function WinningChancesGraph({
  evaluationSet,
  labels,
  turningPly,
  turningColour,
  ahead,
  colours,
  selectedPly,
  onSelect,
}: Readonly<{
  evaluationSet: EvaluationSet
  /** The move list's label of each ply (`1… e5`). */
  labels: ReadonlyMap<number, string>
  /** The ply of the turning point, if the Game had one. */
  turningPly: number | undefined
  /** The colour of the side whose Move was the turning point. */
  turningColour: string | undefined
  /** The words at the top ("GPT ahead") and the bottom ("Llama ahead"). */
  ahead: Readonly<{ white: string; black: string }>
  colours: Readonly<{ white: string; black: string }>
  selectedPly: number | undefined
  onSelect: (ply: number) => void
}>): ReactElement {
  // Memoised for the same reason as the constants above: the chart's data keeps its identity.
  const data = useMemo(() => storyPoints(evaluationSet.moves), [evaluationSet])
  const labelOf = (ply: number) => labels.get(ply) ?? `Ply ${ply}`

  const points: PointContext = {
    radius: data.length > MANY_MOVES ? 2.5 : 4,
    selectedPly,
    tabbablePly: data.some(({ ply }) => ply === selectedPly) ? selectedPly : data[0]?.ply,
    turningPly,
    turningColour,
    nameOf: ({ ply, white }) =>
      `${labelOf(ply)}: White ${signed(white)}${ply === turningPly ? ', turning point' : ''}`,
    onSelect,
  }

  return (
    <Points value={points}>
      <figure aria-labelledby="game-story-title" className="relative flex flex-col">
        <figcaption id="game-story-title" className="sr-only">
          The story of the game: winning chances for White after each move
        </figcaption>
        <span className="pointer-events-none absolute top-0 left-0 text-xs text-muted-foreground">
          {ahead.white}
        </span>
        <span className="pointer-events-none absolute bottom-0 left-0 text-xs text-muted-foreground">
          {ahead.black}
        </span>
        <StoryChart data={data} colours={colours} labelOf={labelOf} />
      </figure>
    </Points>
  )
}

/** The chances after each judged Move from White's view, split at the baseline. */
function storyPoints(moves: EvaluationSet['moves']): readonly Point[] {
  return moves.map(({ ply, color, winning_chances_after: chances }) => {
    const white = color === 'white' ? chances : -chances
    return { ply, white, whiteAhead: Math.max(white, 0), blackAhead: Math.min(white, 0) }
  })
}

/** The line, the two areas and the tooltip. */
function StoryChart({
  data,
  colours,
  labelOf,
}: Readonly<{
  data: readonly Point[]
  colours: Readonly<{ white: string; black: string }>
  labelOf: (ply: number) => string
}>) {
  const drawIn = useMotionClass('draw-in')
  return (
    // The story draws itself from left to right when shown (#263).
    <ChartContainer config={config} className={cn('aspect-auto h-24 w-full', drawIn)}>
      {/* Recharts' own keyboard layer would add a second Tab stop and answer ← / → too. */}
      <ComposedChart data={data} accessibilityLayer={false} margin={MARGIN}>
        <XAxis dataKey="ply" hide padding={X_PADDING} />
        <YAxis domain={Y_DOMAIN} hide />
        <Area
          dataKey="whiteAhead"
          type="linear"
          stroke="none"
          fill={colours.white}
          fillOpacity={0.35}
          isAnimationActive={false}
          activeDot={false}
        />
        <Area
          dataKey="blackAhead"
          type="linear"
          stroke="none"
          fill={colours.black}
          fillOpacity={0.35}
          isAnimationActive={false}
          activeDot={false}
        />
        <ReferenceLine y={0} stroke="var(--foreground)" strokeOpacity={0.3} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                // The hovered point is one of `data`: found by identity, it needs no cast.
                const hovered: unknown = payload[0]?.payload
                const point = data.find((candidate) => candidate === hovered)
                return point && labelOf(point.ply)
              }}
              formatter={(value, name) => (name === 'white' ? signed(Number(value)) : null)}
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
      </ComposedChart>
    </ChartContainer>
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
  /** The dot's datum, which Recharts types as `any`. */
  payload?: unknown
}): ReactElement {
  if (cx === undefined || cy === undefined || !isDotPoint(payload)) {
    return <g key={`none-${String(index)}`} />
  }
  return <PointButton key={payload.ply} cx={cx} cy={cy} point={payload} />
}

function isDotPoint(datum: unknown): datum is DotPoint {
  return (
    typeof datum === 'object' &&
    datum !== null &&
    'ply' in datum &&
    typeof datum.ply === 'number' &&
    'white' in datum &&
    typeof datum.white === 'number'
  )
}

/** One point of the graph; when it becomes the selected one it takes the focus from another point. */
function PointButton({ cx, cy, point }: Readonly<{ cx: number; cy: number; point: DotPoint }>) {
  const points = useContext(Points)
  const circle = useRef<SVGCircleElement>(null)
  const selected = points?.selectedPly === point.ply
  useEffect(() => {
    if (selected && circle.current?.closest('figure')?.contains(document.activeElement)) {
      circle.current.focus({ preventScroll: true })
    }
  }, [selected])
  if (!points) return null
  const turning = points.turningPly === point.ply
  return (
    <circle
      ref={circle}
      role="button"
      tabIndex={points.tabbablePly === point.ply ? 0 : -1}
      aria-label={points.nameOf(point)}
      aria-current={selected ? 'true' : undefined}
      cx={cx}
      cy={cy}
      r={selected || turning ? 6 : points.radius}
      fill={selected || turning ? 'var(--move-dot)' : 'var(--background)'}
      stroke={turning && !selected ? points.turningColour : 'var(--color-white)'}
      strokeWidth={turning ? 3 : 2}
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
