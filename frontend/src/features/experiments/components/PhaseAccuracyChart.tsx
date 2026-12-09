import type { ReactElement } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import type { ExperimentResults } from '../api.ts'
import { formatDecimal } from '../resultsFormat.ts'
import { ChartFigure } from './ChartFigure.tsx'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/ui/chart.tsx'

type Phase = keyof ExperimentResults['leaderboard'][number]['accuracy_by_phase']

const PHASES: readonly { phase: Phase; label: string }[] = [
  { phase: 'opening', label: 'Opening' },
  { phase: 'middlegame', label: 'Middlegame' },
  { phase: 'endgame', label: 'Endgame' },
]

const config = Object.fromEntries(
  PHASES.map(({ phase, label }) => [phase, { label, color: `var(--phase-${phase})` }]),
) satisfies ChartConfig

const TITLE = 'Accuracy by game phase'
const MAX_ACCURACY = 100
/** One row of three bars per Agent, plus the axis below. */
const AGENT_ROW_HEIGHT_PX = 56
const AXIS_HEIGHT_PX = 48

/**
 * Where play breaks down (product design §5, view 4): each Agent's mean Accuracy over its judged
 * Moves in the opening, middlegame and endgame (research design §19), on an ordinal one-hue
 * scale. A phase the Agent played no judged Move in has no bar and a dash in the table.
 */
export function PhaseAccuracyChart({
  results,
}: Readonly<{ results: ExperimentResults }>): ReactElement {
  const data = results.leaderboard.map((row) => ({
    agent: row.agent.name,
    ...row.accuracy_by_phase,
  }))

  return (
    <ChartFigure
      title={TITLE}
      note="Mean Accuracy (0–100) of the judged Moves played in each phase. Endgame: at most 6 queens, rooks, bishops and knights left; opening: up to move 10."
      config={config}
      legend={PHASES.map(({ phase, label }) => ({ label, color: `var(--phase-${phase})` }))}
      table={{
        rowLabel: 'Agent',
        columns: PHASES.map(({ label }) => label),
        rows: results.leaderboard.map((row) => ({
          header: row.agent.name,
          cells: PHASES.map(({ phase }) => formatDecimal(row.accuracy_by_phase[phase], 1)),
        })),
      }}
    >
      <ChartContainer
        config={config}
        className="aspect-auto w-full"
        style={{ height: `${String(AXIS_HEIGHT_PX + AGENT_ROW_HEIGHT_PX * data.length)}px` }}
      >
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 16, left: 8 }}>
          <CartesianGrid horizontal={false} />
          <XAxis
            type="number"
            domain={[0, MAX_ACCURACY]}
            ticks={[0, 25, 50, 75, 100]}
            tickLine={false}
            label={{ value: 'Accuracy (0–100)', position: 'insideBottom', offset: -8 }}
          />
          <YAxis type="category" dataKey="agent" tickLine={false} width={180} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, name) => `${String(name)}: ${Number(value).toFixed(1)}`}
              />
            }
          />
          {PHASES.map(({ phase, label }) => (
            <Bar
              key={phase}
              dataKey={phase}
              name={label}
              fill={`var(--color-${phase})`}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ChartContainer>
    </ChartFigure>
  )
}
