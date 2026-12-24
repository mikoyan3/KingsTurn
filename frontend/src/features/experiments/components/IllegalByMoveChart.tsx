import type { ReactElement } from 'react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { AXIS_TITLE, CHART_HEIGHT_PX, CHART_MARGIN } from '../agentChart.ts'
import type { AgentRow } from '../agentRows.ts'
import type { LeaderboardRow } from '../api.ts'
import { attemptRate } from '../findings.ts'
import { ChartFigure } from './ChartFigure.tsx'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/ui/chart.tsx'
import { formatDecimal } from '@/shared/lib/format.ts'

type MoveNumber = LeaderboardRow['illegal_move_attempts_by_move_number'][number]

const BAND_MOVES = 10
const MAX_OWN_LINES = 4
const OTHER = { name: 'Other agents', colour: 'var(--chart-5)' }
/** Lines of one colour differ in their dashes: an Experiment can have many Agents of one Model. */
const DASHES = ['none', '7 4', '2 4', '10 3 2 3', '4 2']

interface Series {
  key: string
  label: string
  color: string
  dash: string
  plays: readonly MoveNumber[]
}

/**
 * Losing track of the board over a Game (product design §5, view 8): Illegal move attempts per
 * 100 Turns in each band of ten moves, one line per Agent in its own colour. Bands, not single move
 * numbers: late moves are reached by few Games, and a single Turn would swing the line. With more
 * than five Agents only the four with the most attempts per Turn get their own line; the rest are
 * pooled as "Other Agents". The table lists every Agent.
 */
export function IllegalByMoveChart({
  finding,
  rows,
  className,
}: Readonly<{ finding: string; rows: readonly AgentRow[]; className: string }>): ReactElement {
  const playing = rows.filter(({ row }) => row.turns > 0)
  const bands = bandsOf(playing.flatMap(({ row }) => row.illegal_move_attempts_by_move_number))
  const series = seriesOf(playing)
  const bandRates = bands.map((band) => ({
    band: bandLabel(band),
    ...Object.fromEntries(series.map(({ key, plays }) => [key, rateIn(plays, band)])),
  }))
  const config = Object.fromEntries(
    series.map(({ key, label, color }) => [key, { label, color }]),
  ) satisfies ChartConfig

  return (
    <ChartFigure
      title="Illegal move attempts by move number"
      finding={finding}
      note="Per 100 turns, in bands of 10 moves."
      className={className}
      config={config}
      legend={series.map(({ label, color, dash }) => ({ label, color, dash }))}
      table={{
        rowLabel: 'Agent',
        columns: bands.map((band) => `Moves ${bandLabel(band)}`),
        rows: playing.map(({ row, name }) => ({
          header: name,
          cells: bands.map((band) =>
            formatDecimal(rateIn(row.illegal_move_attempts_by_move_number, band), 1),
          ),
        })),
      }}
    >
      <BandLines bandRates={bandRates} series={series} config={config} />
    </ChartFigure>
  )
}

/** The graph itself: one line per series over the bands. */
function BandLines({
  bandRates,
  series,
  config,
}: Readonly<{
  bandRates: readonly Readonly<Record<string, string | number | null>>[]
  series: readonly Series[]
  config: ChartConfig
}>): ReactElement {
  return (
    <ChartContainer
      config={config}
      className="aspect-auto w-full"
      style={{ height: `${String(CHART_HEIGHT_PX)}px` }}
    >
      <LineChart data={bandRates} margin={CHART_MARGIN}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="band"
          tickLine={false}
          padding={{ left: 12, right: 12 }}
          label={{ ...AXIS_TITLE, value: 'Move number' }}
        />
        <YAxis
          tickLine={false}
          width={48}
          label={{
            value: 'Illegal attempts / 100 turns',
            angle: -90,
            position: 'insideLeft',
            fill: AXIS_TITLE.fill,
            style: { textAnchor: 'middle' },
          }}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(band) => `Moves ${String(band)}`}
              formatter={(value, name) => `${String(name)}: ${Number(value).toFixed(1)}`}
            />
          }
        />
        {series.map(({ key, label, dash }) => (
          <Line
            key={key}
            dataKey={key}
            name={label}
            stroke={`var(--color-${key})`}
            strokeWidth={2}
            strokeDasharray={dash}
            dot={{
              r: 4,
              fill: `var(--color-${key})`,
              stroke: 'var(--background)',
              strokeWidth: 2,
              strokeDasharray: 'none',
            }}
            connectNulls={false}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ChartContainer>
  )
}

/** Each band of ten moves any Agent played in, lowest first: band 0 is moves 1–10. */
function bandsOf(plays: readonly MoveNumber[]): number[] {
  return [...new Set(plays.map(({ move_number }) => bandOf(move_number)))].sort((a, b) => a - b)
}

function bandOf(moveNumber: number): number {
  return Math.floor((moveNumber - 1) / BAND_MOVES)
}

/** `1–10`, `11–20`, … */
function bandLabel(band: number): string {
  return `${String(band * BAND_MOVES + 1)}–${String((band + 1) * BAND_MOVES)}`
}

/** Illegal move attempts per 100 Turns in `band`; `null` when no Turn was played in it. */
function rateIn(plays: readonly MoveNumber[], band: number): number | null {
  return attemptRate(plays.filter(({ move_number }) => bandOf(move_number) === band)).rate
}

/** The lines: every Agent if there are at most five, else the four most error-prone and "Other". */
function seriesOf(playing: readonly AgentRow[]): Series[] {
  const byRate = [...playing].sort((a, b) => overallRate(b) - overallRate(a))
  const own = playing.length <= MAX_OWN_LINES + 1 ? byRate : byRate.slice(0, MAX_OWN_LINES)
  const rest = byRate.slice(own.length)
  const lines = playing.filter((agent) => own.includes(agent))
  return [
    ...lines.map(({ row, name, colour }, index) => ({
      key: `agent${String(index)}`,
      label: name,
      color: colour,
      dash:
        DASHES[lines.slice(0, index).filter((before) => before.colour === colour).length] ?? 'none',
      plays: row.illegal_move_attempts_by_move_number,
    })),
    ...(rest.length > 0
      ? [
          {
            key: 'other',
            label: OTHER.name,
            color: OTHER.colour,
            dash: 'none',
            plays: rest.flatMap(({ row }) => row.illegal_move_attempts_by_move_number),
          },
        ]
      : []),
  ]
}

function overallRate({ row }: AgentRow): number {
  return row.illegal_move_attempts_per_100_turns ?? 0
}
