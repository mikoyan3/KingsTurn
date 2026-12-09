import type { ReactElement } from 'react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import type { ExperimentResults, LeaderboardRow } from '../api.ts'
import { formatDecimal } from '../resultsFormat.ts'
import { ChartFigure } from './ChartFigure.tsx'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/ui/chart.tsx'

type MoveNumber = LeaderboardRow['illegal_move_attempts_by_move_number'][number]

const TITLE = 'Illegal move attempts by move number'
const BAND_MOVES = 10
const PER_100 = 100
const HEIGHT_PX = 320
/** The chart tokens in their fixed order (index.css); the last is the neutral "Other Agents". */
const SERIES_COLOURS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)']
const OTHER_COLOUR = 'var(--chart-5)'
const OTHER = 'Other Agents'

interface Series {
  key: string
  label: string
  color: string
  plays: readonly MoveNumber[]
}

/**
 * Losing track of the board over a Game (product design §5, view 8): Illegal move attempts per
 * 100 Turns in each band of ten moves, one line per Agent. Bands, not single move numbers: late
 * moves are reached by few Games, and a single Turn would swing the line. At most four Agents get
 * their own line, the four with the most attempts per Turn; the rest are pooled as "Other Agents"
 * (dataviz skill: no fifth series hue). The table lists every Agent.
 */
export function IllegalByMoveChart({
  results,
}: Readonly<{ results: ExperimentResults }>): ReactElement {
  const playing = results.leaderboard.filter((row) => row.turns > 0)
  const bands = bandsOf(playing.flatMap((row) => row.illegal_move_attempts_by_move_number))
  const series = seriesOf(playing)
  const config = Object.fromEntries(
    series.map(({ key, label, color }) => [key, { label, color }]),
  ) satisfies ChartConfig
  const data = bands.map((band) => ({
    band: bandLabel(band),
    ...Object.fromEntries(series.map(({ key, plays }) => [key, rateIn(plays, band)])),
  }))

  return (
    <ChartFigure
      title={TITLE}
      note="Illegal move attempts per 100 Turns, by the move number of the position before the Turn, in bands of 10 moves."
      config={config}
      legend={series.map(({ label, color }) => ({ label, color }))}
      table={{
        rowLabel: 'Agent',
        columns: bands.map((band) => `Moves ${bandLabel(band)}`),
        rows: playing.map((row) => ({
          header: row.agent.name,
          cells: bands.map((band) =>
            formatDecimal(rateIn(row.illegal_move_attempts_by_move_number, band), 1),
          ),
        })),
      }}
    >
      <ChartContainer
        config={config}
        className="aspect-auto w-full"
        style={{ height: `${String(HEIGHT_PX)}px` }}
      >
        <LineChart data={data} margin={{ top: 12, right: 24, bottom: 24, left: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="band"
            tickLine={false}
            label={{ value: 'Move number', position: 'insideBottom', offset: -12 }}
          />
          <YAxis
            tickLine={false}
            label={{ value: 'Illegal attempts / 100 Turns', angle: -90, position: 'insideLeft' }}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, name) => `${String(name)}: ${Number(value).toFixed(1)}`}
              />
            }
          />
          {series.map(({ key, label }) => (
            <Line
              key={key}
              dataKey={key}
              name={label}
              stroke={`var(--color-${key})`}
              strokeWidth={2}
              dot={{
                r: 4,
                fill: `var(--color-${key})`,
                stroke: 'var(--background)',
                strokeWidth: 2,
              }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ChartContainer>
    </ChartFigure>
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
  const inBand = plays.filter(({ move_number }) => bandOf(move_number) === band)
  const turns = inBand.reduce((sum, play) => sum + play.turns, 0)
  const attempts = inBand.reduce((sum, play) => sum + play.illegal_move_attempts, 0)
  return turns ? (PER_100 * attempts) / turns : null
}

/** The lines: every Agent if there are at most five, else the four most error-prone and "Other". */
function seriesOf(playing: readonly LeaderboardRow[]): Series[] {
  const own = (row: LeaderboardRow, index: number): Series => ({
    key: `agent${String(index)}`,
    label: row.agent.name,
    color: SERIES_COLOURS[index] ?? OTHER_COLOUR,
    plays: row.illegal_move_attempts_by_move_number,
  })
  if (playing.length <= SERIES_COLOURS.length + 1) {
    return playing.map((row, index) =>
      index < SERIES_COLOURS.length ? own(row, index) : { ...own(row, index), color: OTHER_COLOUR },
    )
  }
  const byRate = [...playing].sort(
    (a, b) =>
      (b.illegal_move_attempts_per_100_turns ?? 0) - (a.illegal_move_attempts_per_100_turns ?? 0),
  )
  const shown = new Set(byRate.slice(0, SERIES_COLOURS.length))
  const rest = playing.filter((row) => !shown.has(row))
  return [
    ...playing.filter((row) => shown.has(row)).map(own),
    {
      key: 'other',
      label: OTHER,
      color: OTHER_COLOUR,
      plays: rest.flatMap((row) => row.illegal_move_attempts_by_move_number),
    },
  ]
}
